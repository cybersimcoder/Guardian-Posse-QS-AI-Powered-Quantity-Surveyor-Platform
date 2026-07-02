import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'wouter';
import {
  ShieldCheck,
  Cpu,
  GitBranch,
  FileCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowUpRight,
  Lock,
} from 'lucide-react';

const TIERS = [
  {
    icon: ShieldCheck,
    label: '01 · Edge tier',
    title: 'A deterministic gate at the decode boundary',
    body: 'The moment NeurPac-decoded telemetry lands, a dependency-light, sub-millisecond gate runs locally — no model inference on the hot path. It returns verified / caveated / rejected before autonomy acts, and stamps a tamper-evident attestation receipt against a measured fast-path budget.',
  },
  {
    icon: GitBranch,
    label: '02 · Core tier',
    title: 'A second opinion that re-derives the verdict',
    body: 'Flagged or rejected receipts are uplinked off the hot path to a deferred multi-agent core. It refuses to take the edge verdict on faith — it re-derives the result from the payload itself and trusts the answer only when both derivations agree. A forged receipt has nothing to agree with, so it is caught.',
  },
  {
    icon: FileCheck,
    label: '03 · Accountable record',
    title: 'Every verdict leaves an audit trail',
    body: 'Each receipt is persisted to the durable ledger on the core and wired to the Guardian Posse\u2122 relay — best-effort, never blocking the edge. The relay stays dormant until a live session is configured. The data plane becomes reviewable instead of a black box, turning every verdict into continuous, regenerable compliance evidence.',
  },
];

const VERDICTS = [
  { icon: CheckCircle2, label: 'Verified', tone: 'text-primary', ring: 'border-primary/40 bg-primary/5' },
  { icon: AlertTriangle, label: 'Caveated', tone: 'text-amber-300', ring: 'border-amber-500/40 bg-amber-500/5' },
  { icon: XCircle, label: 'Rejected', tone: 'text-red-300', ring: 'border-red-500/40 bg-red-500/5' },
];

export function VerigateSolution() {
  const reduce = useReducedMotion();
  return (
    <section id="verigate" className="py-24 bg-background border-t border-border relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10" />
      <motion.div
        aria-hidden
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[44rem] h-64 bg-primary/5 blur-[140px] pointer-events-none"
        animate={reduce ? undefined : { opacity: [0.4, 0.85, 0.4], scale: [1, 1.1, 1] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        <div className="text-center mb-14">
          <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
            The verification gate · what we do with VeriGate
          </span>
          <h2 className="text-3xl md:text-5xl font-bold mt-6 mb-5">We make &ldquo;refuse bad data&rdquo; provable.</h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto leading-relaxed">
            Compaction moves more telemetry over the links you already have. <strong className="text-foreground">VeriGate</strong>{' '}
            is how that telemetry stays trustworthy: a deterministic gate that checks decoded autonomy data at the edge and
            refuses to pass anything it cannot stand behind — with a receipt the core independently re-derives.
          </p>
        </div>

        {/* Two-tier solution */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
          {TIERS.map((t, i) => (
            <motion.div
              key={t.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              whileHover={reduce ? undefined : { y: -4 }}
              className="group border border-border bg-card rounded-xl p-6 hover:border-primary/40 hover:shadow-[0_0_30px_-12px_rgba(0,229,255,0.35)] transition-all"
            >
              <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-hover:rotate-0">
                <t.icon className="w-5 h-5 text-primary" />
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-primary mb-2">{t.label}</div>
              <h3 className="font-bold text-foreground text-lg mb-3 leading-snug">{t.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{t.body}</p>
            </motion.div>
          ))}
        </div>

        {/* Verdict legend */}
        <div className="border border-border bg-card rounded-xl p-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
              Refusal is <strong className="text-foreground">structural</strong>, not a post-hoc clamp: hard checks reject,
              soft checks caveat. Every decoded payload resolves to one of three verdicts before autonomy acts.
            </p>
            <div className="flex items-center gap-3 shrink-0">
              {VERDICTS.map((v) => (
                <div
                  key={v.label}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-mono uppercase tracking-widest ${v.ring} ${v.tone}`}
                >
                  <v.icon className="w-3.5 h-3.5" />
                  {v.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Codeword Round-Trip Attestation — built */}
        <div className="border border-sky-500/40 bg-sky-500/[0.04] rounded-xl p-8 md:p-10 relative overflow-hidden mb-8">
          <div className="absolute top-0 right-0 w-72 h-72 bg-sky-500/5 blur-[120px] pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded bg-sky-500/10 border border-sky-500/20 flex items-center justify-center shrink-0">
                <Cpu className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-sky-300/90 mb-1">Built · keyed authentication · synthetic</div>
                <div className="font-bold text-foreground">Codeword Round-Trip Attestation (CRTA)</div>
              </div>
            </div>
            <p className="text-muted-foreground leading-relaxed max-w-3xl mb-3">
              The other six checks verify the <em className="text-foreground/90 not-italic">decoded payload</em>. What they cannot prove is
              that the codebook codeword the decoder consumed is bit-identical to the codeword the encoder emitted — a drifted or
              substituted codebook can decode to a structurally valid payload that silently differs from the source.
            </p>
            <p className="text-muted-foreground leading-relaxed max-w-3xl">
              <strong className="text-foreground">What is built:</strong> the encoder stamps each codeword block with a compact keyed
              HMAC-SHA256 tag; at the decode window the gate recomputes that tag from the codeword actually consumed and accepts only
              when encoder-tag equals decoder-recomputed-tag. A mismatch is rejected at the boundary as the seventh check,{' '}
              <code className="text-foreground/90">codeword.roundtrip</code>, and the core re-derives it. Because the tag is keyed, it is{' '}
              <strong className="text-foreground">true authentication</strong> of the codeword&harr;codebook binding — unlike the non-keyed
              digest. It runs end to end today on <strong className="text-foreground">synthetic codeword bits with a co-located demo key</strong>;
              real per-link key provisioning and encoder-side integration remain future work.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <Link
            href="/verigate"
            data-testid="link-verigate-spec"
            className="inline-flex items-center justify-center px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
          >
            Read the full VeriGate spec
          </Link>
          <Link
            href="/cmmc"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            CMMC readiness map <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed mt-8 max-w-3xl flex items-start gap-2">
          <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-muted-foreground/60" />
          <span>
            All telemetry shown is <strong className="text-foreground/80">synthetic</strong> through a surrogate codec; figures
            validate the measurement harness, not NeurPac performance or any fielded deployment. The keyed codeword tag (CRTA)
            authenticates the codeword&harr;codebook binding, but the receipt digest itself stays non-keyed (tamper-evidence, not
            authentication). Latency is a measured target on the host, not a real-time guarantee.
          </span>
        </p>
      </div>
    </section>
  );
}
