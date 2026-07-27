import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useActiveVertical } from '@/hooks/use-active-vertical';
import { VerticalSwitcher } from '@/components/VerticalSwitcher';
import { PcmCellGrid } from '@/components/PcmCellGrid';
import { ChevronDown, Radio, Satellite, Film, ShieldCheck } from 'lucide-react';

function ScrollCue() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY < 120);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <a
      href="#markets"
      className={`hidden md:flex fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex-col items-center gap-1 rounded-full border border-border bg-background/90 backdrop-blur-sm px-4 py-2 shadow-lg text-muted-foreground hover:text-primary hover:border-primary/50 transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      data-testid="link-scroll-cue"
    >
      <span className="text-[13px] font-mono uppercase tracking-widest">Scroll for platforms</span>
      <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none" />
    </a>
  );
}

// ── Satellite CRTA receipt feed ───────────────────────────────────────────────
const CRTA_ROWS = [
  { tag: 'FRAME-00412', hash: 'a3f9…c821', relay: 'SAT-RELAY-07', ok: true  },
  { tag: 'FRAME-00413', hash: 'b12e…49d3', relay: 'SAT-RELAY-07', ok: true  },
  { tag: 'FRAME-00414', hash: 'c08a…f17b', relay: 'GROUND-XMIT',  ok: true  },
  { tag: 'FRAME-00415', hash: 'd55f…0ae2', relay: 'SAT-RELAY-07', ok: true  },
  { tag: 'FRAME-00416', hash: 'e71c…3bc9', relay: 'SAT-RELAY-07', ok: false },
  { tag: 'FRAME-00417', hash: 'f3a0…d442', relay: 'GROUND-XMIT',  ok: true  },
  { tag: 'FRAME-00418', hash: '09b7…a110', relay: 'SAT-RELAY-07', ok: true  },
];

function CrtaFeed() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick(t => t + 1), 1600);
    return () => clearInterval(id);
  }, [reduce]);
  const rows = [
    ...CRTA_ROWS.slice(tick % CRTA_ROWS.length),
    ...CRTA_ROWS.slice(0, tick % CRTA_ROWS.length),
  ];
  return (
    <div className="overflow-hidden relative h-[108px]" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-card to-transparent z-10" />
      <div className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-card to-transparent z-10" />
      <motion.div
        key={tick}
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="space-y-1.5"
      >
        {rows.slice(0, 4).map((r, i) => (
          <div
            key={`${tick}-${i}`}
            className="flex items-center justify-between gap-2 text-[13px] font-mono"
            style={{ opacity: 1 - i * 0.22 }}
          >
            <span className={r.ok ? 'text-primary font-bold w-28 shrink-0' : 'text-amber-400 font-bold w-28 shrink-0'}>
              {r.tag}
            </span>
            <span className="text-muted-foreground/80 truncate flex-1">{r.hash}</span>
            <span className={`text-[13px] shrink-0 ${r.ok ? 'text-primary/70' : 'text-amber-400/80'}`}>
              {r.ok ? '✓ sealed' : '⚠ retx'}
            </span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Link stats — cycle bandwidth / latency ────────────────────────────────────
const LINK_STATS = [
  { label: 'Throughput', value: '18.4 Mbps', sub: 'Ka-band downlink' },
  { label: 'Latency',    value: '612 ms',    sub: 'GEO round-trip'   },
  { label: 'Compressed', value: '89.3%',     sub: 'NucleusRTOS codec' },
];
function LinkStats() {
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setIdx(i => (i + 1) % LINK_STATS.length), 2200);
    return () => clearInterval(id);
  }, [reduce]);
  const s = LINK_STATS[idx];
  return (
    <motion.div
      key={idx}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex items-baseline gap-2"
    >
      <span className="text-2xl font-bold text-primary font-mono">{s.value}</span>
      <span className="text-[13px] font-mono text-muted-foreground">{s.label} · {s.sub}</span>
    </motion.div>
  );
}

// ── Right panel ───────────────────────────────────────────────────────────────
function SatelliteTelemetryPanel() {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-5 items-center">
      {/* GP Logo */}
      <motion.div
        initial={reduce ? false : { opacity: 0, scale: 0.88 }}
        animate={reduce ? undefined : { opacity: 1, scale: 1 }}
        transition={reduce ? undefined : { duration: 0.6, ease: 'easeOut' }}
        className="relative"
      >
        <div className="absolute inset-0 rounded-full bg-primary/20 blur-[48px] scale-110 pointer-events-none" />
        <img
          src="/guardianposse-grid/guardian-posse-logo.png"
          alt="Guardian Posse"
          className="relative w-40 h-40 object-contain drop-shadow-[0_0_32px_rgba(0,229,255,0.35)]"
        />
      </motion.div>

      {/* Telemetry panel */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 24 }}
        animate={reduce ? undefined : { opacity: 1, y: 0 }}
        transition={reduce ? undefined : { duration: 0.7, delay: 0.2 }}
        className="w-full rounded-2xl border border-border bg-card/80 backdrop-blur-sm overflow-hidden shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]"
      >
        {/* Status bar */}
        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5 bg-background/40">
          <div className="flex items-center gap-2 text-[13px] font-mono uppercase tracking-[0.2em] text-primary/90">
            <motion.span
              className="inline-block w-2 h-2 rounded-full bg-primary"
              animate={reduce ? undefined : { opacity: [1, 0.25, 1], scale: [1, 0.7, 1] }}
              transition={reduce ? undefined : { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
            />
            VeriGate · Satellite Relay
          </div>
          <div className="flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-wider text-muted-foreground">
            <Satellite className="w-3 h-3" />
            <span>live</span>
          </div>
        </div>

        {/* Video file metadata */}
        <div className="px-4 pt-4 pb-3 border-b border-border/60">
          <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-[0.22em] text-muted-foreground mb-3">
            <Film className="w-3 h-3" />
            video payload · in transit
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] font-mono">
            <div className="text-muted-foreground">File</div>
            <div className="text-foreground truncate">ISR_FEED_2026-07-17.h264</div>
            <div className="text-muted-foreground">Codec</div>
            <div className="text-primary">H.264 · lossless chain</div>
            <div className="text-muted-foreground">Frames</div>
            <div className="text-foreground">30 fps · GOP=12</div>
            <div className="text-muted-foreground">Raw size</div>
            <div className="text-foreground">847 MB</div>
            <div className="text-muted-foreground">Compressed</div>
            <div className="text-primary font-bold">91 MB · 89.3% reduction</div>
          </div>
        </div>

        {/* Live link stat */}
        <div className="px-4 pt-3 pb-3 border-b border-border/60">
          <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-muted-foreground mb-2">
            satellite link · live metric
          </div>
          <LinkStats />
        </div>

        {/* CRTA receipt feed */}
        <div className="px-4 pt-3 pb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-muted-foreground flex items-center gap-1.5">
              <ShieldCheck className="w-3 h-3 text-primary" />
              CRTA receipt chain · streaming
            </div>
            <div className="text-[13px] font-mono text-primary/70">sha384 · per-frame</div>
          </div>
          <CrtaFeed />
        </div>
      </motion.div>
    </div>
  );
}

// ── Hero ──────────────────────────────────────────────────────────────────────
export function Hero() {
  const { vertical } = useActiveVertical();
  const reduce = useReducedMotion();

  return (
    <section className="relative min-h-[90vh] flex items-center bg-background overflow-hidden border-b border-border">
      {/* PCM cell grid — full hero height so it flows through H1 and subtitles */}
      <div className="absolute inset-0 pointer-events-none"><PcmCellGrid maxHeight={1100} /></div>
      {/* Gradient veil: strong at bottom so text pops, nearly transparent at top */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-background/30 to-background/80" />
      <div className="absolute inset-0 scanlines opacity-40" />
      <div className="absolute inset-0 noise-overlay opacity-40" />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-primary/8 blur-[160px] rounded-full pointer-events-none" />

      {/* GP logo badge — decorative bottom-right, matching guardian-qs hub style */}
      <motion.img
        src="/guardianposse-grid/guardian-posse-logo.png"
        alt="Guardian Posse"
        className="absolute bottom-8 right-8 w-36 h-36 object-contain drop-shadow-[0_0_52px_rgba(0,229,255,0.45)] pointer-events-none hidden lg:block z-10"
        initial={reduce ? false : { opacity: 0, scale: 0.75 }}
        animate={reduce ? undefined : { opacity: 1, scale: 1 }}
        transition={reduce ? undefined : { duration: 0.9, delay: 0.4, ease: 'easeOut' }}
      />

      <ScrollCue />

      <div className="container relative z-10 mx-auto px-6 max-w-6xl pt-20 md:pt-24 pb-16">
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 20 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={reduce ? undefined : { duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-3 mb-4 px-4 py-2 rounded-full border border-border bg-card/50 backdrop-blur-sm">
              <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                Guardian Posse™ · Critical Infrastructure AI Governance
              </span>
            </div>

            {/* PQC governance status chips */}
            <div className="flex flex-wrap items-center gap-2 mb-6">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[13px] font-mono font-bold uppercase tracking-widest" style={{ borderColor: 'rgba(139,92,246,0.5)', background: 'rgba(139,92,246,0.12)', color: '#8B5CF6' }}>
                <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: '#8B5CF6' }} />
                PQC Governance Active
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[13px] font-mono font-bold uppercase tracking-widest" style={{ borderColor: 'rgba(139,92,246,0.4)', background: 'rgba(139,92,246,0.08)', color: '#a78bfa' }}>
                ML-DSA-65 · FIPS 204
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest text-muted-foreground" style={{ borderColor: 'rgba(139,92,246,0.25)', background: 'rgba(139,92,246,0.05)' }}>
                SHA-384 · CNSA 2.0
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest text-muted-foreground" style={{ borderColor: 'rgba(139,92,246,0.25)', background: 'rgba(139,92,246,0.05)' }}>
                AGCS v1 · FIPS 140-3
              </span>
            </div>

            <h1 className="text-5xl md:text-7xl lg:text-[6.5rem] font-bold tracking-tight leading-[1.02] mb-8">
              {vertical.heroLine.split(' ').slice(0, -1).join(' ')}{' '}
              <span className="text-gradient-volt italic font-serif">
                {vertical.heroLine.split(' ').slice(-1).join(' ')}
              </span>
              <br />
              {vertical.heroAccent}
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-8 font-mono leading-relaxed">
              {vertical.positioning}
            </p>

            <div className="mb-10">
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Switch Vertical</div>
              <VerticalSwitcher compact />
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <a
                href="#markets"
                className="px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all text-center uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)] hover:shadow-[0_0_45px_rgba(0,229,255,0.35)]"
              >
                See Governance Demos
              </a>
              <a
                href="#calculator"
                className="px-8 py-4 bg-card border border-border text-foreground font-bold rounded hover:bg-muted transition-all text-center uppercase tracking-wide text-sm"
              >
                Calculate ROI
              </a>
              <a
                href={`${import.meta.env.BASE_URL}cyber-ai-governance`}
                className="px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all text-center uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
              >
                AI Governance Bridge →
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-primary" /> FAM-AG live · MIA → IAR → ACL → RDP receipt chain
              </span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-primary" /> EU AI Act · NIST AI RMF · ISO 42001 · CISA mapped
              </span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-primary" /> 890+ inventions total · 38 USPTO filings
              </span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#00FFC8]" style={{ color: '#00FFC8' }} /> PQ Secure Messenger live · ML-KEM-768 · ML-DSA-65
              </span>
            </div>
          </motion.div>
      </div>
    </section>
  );
}
