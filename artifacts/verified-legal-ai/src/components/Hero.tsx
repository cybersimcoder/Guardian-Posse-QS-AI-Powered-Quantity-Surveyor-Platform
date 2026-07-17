import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck, Scale, Satellite } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ── SOC II control evidence feed ──────────────────────────────────────────────
const SOC2_ROWS = [
  { ctrl: "CC6.1", label: "Logical Access Controls",   hash: "a3f9…c821", ok: true  },
  { ctrl: "CC7.2", label: "System Monitoring",          hash: "b12e…49d3", ok: true  },
  { ctrl: "CC8.1", label: "Change Management",          hash: "c08a…f17b", ok: true  },
  { ctrl: "CC6.6", label: "External Threats",           hash: "d55f…0ae2", ok: true  },
  { ctrl: "CC9.1", label: "Risk Mitigation",            hash: "e71c…3bc9", ok: false },
  { ctrl: "A1.2",  label: "Availability Monitoring",   hash: "f3a0…d442", ok: true  },
  { ctrl: "CC5.3", label: "Control Objectives Mapped",  hash: "09b7…a110", ok: true  },
];

function Soc2Feed() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick(t => t + 1), 1700);
    return () => clearInterval(id);
  }, [reduce]);
  const rows = [...SOC2_ROWS.slice(tick % SOC2_ROWS.length), ...SOC2_ROWS.slice(0, tick % SOC2_ROWS.length)];
  return (
    <div className="overflow-hidden relative h-[108px]" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-card to-transparent z-10" />
      <div className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-card to-transparent z-10" />
      <motion.div
        key={tick}
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="space-y-1.5"
      >
        {rows.slice(0, 4).map((r, i) => (
          <div key={`${tick}-${i}`} className="flex items-center gap-2 text-[10.5px] font-mono" style={{ opacity: 1 - i * 0.22 }}>
            <span className="text-primary font-bold w-12 shrink-0">{r.ctrl}</span>
            <span className="text-muted-foreground truncate flex-1">{r.label}</span>
            <span className="text-muted-foreground/60 shrink-0">{r.hash}</span>
            <span className={`text-[9px] shrink-0 ${r.ok ? "text-primary/70" : "text-amber-400/80"}`}>
              {r.ok ? "✓" : "⚠"}
            </span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Cycling coverage stat ─────────────────────────────────────────────────────
const STATS = [
  { label: "SOC II CC Controls covered",   value: "100%"  },
  { label: "Citations independently re-derived", value: "Every one" },
  { label: "Filed innovations (GP)",        value: "500+"  },
  { label: "Avg confidence score",         value: "0.91"  },
];
function CyclingStat() {
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setIdx(i => (i + 1) % STATS.length), 2400);
    return () => clearInterval(id);
  }, [reduce]);
  const s = STATS[idx];
  return (
    <motion.div key={idx} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
      <div className="text-2xl font-bold text-primary font-mono">{s.value}</div>
      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{s.label}</div>
    </motion.div>
  );
}

// ── Right panel ───────────────────────────────────────────────────────────────
function Soc2Panel() {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-5 items-center">
      {/* GP Logo */}
      <motion.div
        initial={reduce ? false : { opacity: 0, scale: 0.88 }}
        animate={reduce ? undefined : { opacity: 1, scale: 1 }}
        transition={reduce ? undefined : { duration: 0.6, ease: "easeOut" }}
        className="relative"
      >
        <div className="absolute inset-0 rounded-full bg-primary/20 blur-[48px] scale-110 pointer-events-none" />
        <img
          src={`${BASE}/guardian-posse-logo.png`}
          alt="Guardian Posse"
          className="relative w-36 h-36 object-contain drop-shadow-[0_0_28px_rgba(0,229,255,0.35)]"
        />
      </motion.div>

      {/* SOC II telemetry panel */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 24 }}
        animate={reduce ? undefined : { opacity: 1, y: 0 }}
        transition={reduce ? undefined : { duration: 0.7, delay: 0.2 }}
        className="w-full rounded-2xl border border-border bg-card/80 backdrop-blur-sm overflow-hidden shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]"
      >
        {/* Status bar */}
        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5 bg-background/40">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-primary/90">
            <motion.span
              className="inline-block w-2 h-2 rounded-full bg-primary"
              animate={reduce ? undefined : { opacity: [1, 0.25, 1], scale: [1, 0.7, 1] }}
              transition={reduce ? undefined : { duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
            />
            SOC II Type II · Evidence Chain
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="w-3 h-3 text-primary" />
            <span>live</span>
          </div>
        </div>

        {/* Cycling stat */}
        <div className="px-4 pt-4 pb-3 border-b border-border/60">
          <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-muted-foreground flex items-center gap-1.5 mb-2">
            <Scale className="w-3 h-3" />
            platform · live metric
          </div>
          <CyclingStat />
        </div>

        {/* Control categories */}
        <div className="px-4 pt-3 pb-3 border-b border-border/60">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "CC6", title: "Logical Access",  color: "text-primary"   },
              { label: "CC7", title: "Sys Monitoring",  color: "text-violet-400" },
              { label: "CC8", title: "Change Ctrl",     color: "text-amber-400"  },
            ].map(c => (
              <div key={c.label} className="rounded-lg border border-border bg-background/50 px-2 py-1.5 text-center">
                <div className={`text-[10px] font-mono font-bold ${c.color}`}>{c.label}</div>
                <div className="text-[9px] text-muted-foreground leading-tight">{c.title}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Evidence receipt feed */}
        <div className="px-4 pt-3 pb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-muted-foreground flex items-center gap-1.5">
              <Satellite className="w-3 h-3 text-primary" />
              sha256 receipt chain · streaming
            </div>
            <div className="text-[9px] font-mono text-primary/70">per-control</div>
          </div>
          <Soc2Feed />
        </div>

        {/* Invention badge strip */}
        <div className="border-t border-border/40 px-4 py-2 flex items-center gap-2 bg-background/20">
          {["GP-#09", "GP-#12", "GP-#08", "GP-#11"].map(n => (
            <span key={n} className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-primary/30 text-primary/70">
              {n}
            </span>
          ))}
          <span className="text-[9px] font-mono text-muted-foreground/50 ml-auto">submitted 2026-07-07</span>
        </div>
      </motion.div>
    </div>
  );
}

// ── Hero ──────────────────────────────────────────────────────────────────────
export default function Hero() {
  const reduce = useReducedMotion();
  return (
    <section className="relative pt-16 pb-20 md:pt-20 md:pb-28 overflow-hidden">
      {/* Background grid */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(hsl(var(--muted-foreground)/0.07)_1px,transparent_1px)] [background-size:24px_24px] opacity-60" />
      {/* Ambient glows */}
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="glow-blob animate-drift absolute -top-24 -left-16 w-[460px] h-[460px] bg-primary/10" />
        <div className="glow-blob animate-float-slow absolute top-32 -right-20 w-[400px] h-[400px] bg-accent/10" />
        <div className="glow-blob absolute bottom-0 left-1/3 w-[360px] h-[200px] bg-primary/[0.06]" />
      </div>

      <div className="container mx-auto px-4 md:px-8 max-w-7xl">
        <div className="grid lg:grid-cols-[1fr_400px] gap-12 lg:gap-16 items-center">

          {/* ── Left: copy ── */}
          <motion.div
            initial={reduce ? false : { opacity: 0, x: -20 }}
            animate={reduce ? undefined : { opacity: 1, x: 0 }}
            transition={reduce ? undefined : { duration: 0.6 }}
          >
            {/* GP chip */}
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 backdrop-blur px-3 py-1 text-xs font-mono uppercase tracking-[0.15em] text-muted-foreground shadow-sm mb-8">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 animate-ping" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
              </span>
              Guardian Posse™ · Verified Legal AI
            </div>

            {/* Headline */}
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-serif font-medium tracking-tight leading-[1.08] mb-6">
              The law,{" "}
              <span className="text-primary">verified.</span>
              <br />
              Every claim{" "}
              <span className="text-sheen">receipted.</span>
            </h1>

            {/* Sub */}
            <p className="text-lg md:text-xl text-muted-foreground max-w-xl leading-relaxed mb-6 font-sans">
              Every citation independently re-derived before it reaches a lawyer.
              Every run sealed into a sha256-chained cryptographic receipt — SOC II·CC mapped,
              EU AI Act aligned, NIST AI RMF ready. <span className="text-foreground font-medium">No hallucinated authority ships.</span>
            </p>

            {/* Trust claims strip */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> Zero-trust drafting</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> Primary-authority corpus</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> 500+ filed innovations</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> SOC II · EU AI Act · NIST AI RMF</span>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-start gap-4">
              <a
                href="#architecture"
                className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-lg hover:-translate-y-0.5 h-11 px-8 shadow-[0_0_24px_rgba(0,229,255,0.2)]"
                data-testid="button-view-architecture"
              >
                View Architecture
                <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
              </a>
              <a
                href="#thesis"
                className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all border border-input bg-background/80 backdrop-blur hover:bg-muted hover:-translate-y-0.5 h-11 px-8"
                data-testid="button-read-thesis"
              >
                Read the Thesis
              </a>
              <a
                href={`${BASE}/demo`}
                className="inline-flex items-center gap-1.5 justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all text-muted-foreground hover:text-foreground h-11 px-4 underline decoration-border underline-offset-4"
              >
                Try the demo →
              </a>
            </div>
          </motion.div>

          {/* ── Right: logo + SOC II telemetry panel ── */}
          <div className="hidden lg:block">
            <Soc2Panel />
          </div>
        </div>
      </div>
    </section>
  );
}
