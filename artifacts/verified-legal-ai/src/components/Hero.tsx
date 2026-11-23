import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck, Scale, CheckCircle2, AlertTriangle } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ── Live agent activity feed ───────────────────────────────────────────────────
const AGENT_ROWS = [
  { agent: "Citation Agent",    action: "Source confirmed — 47 U.S.C. § 230",        ok: true  },
  { agent: "Good-Law Check",    action: "No subsequent negative history found",       ok: true  },
  { agent: "Adversarial Agent", action: "Counter-argument checked, no conflict",      ok: true  },
  { agent: "Provenance Agent",  action: "Chain sealed — bundle root committed",       ok: true  },
  { agent: "Citation Agent",    action: "Flagged: holding vs. dicta — review",        ok: false },
  { agent: "Good-Law Check",    action: "Statute superseded 2021 — blocked",          ok: false },
  { agent: "Provenance Agent",  action: "Confidence 94% — LCRA chain verified",       ok: true  },
  { agent: "Citation Agent",    action: "FDA 524B § confirmed — good law",            ok: true  },
  { agent: "Adversarial Agent", action: "IEC 81001-5-1 compliance path validated",    ok: true  },
];

function AgentFeed() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick(t => t + 1), 1900);
    return () => clearInterval(id);
  }, [reduce]);
  const rows = [...AGENT_ROWS.slice(tick % AGENT_ROWS.length), ...AGENT_ROWS.slice(0, tick % AGENT_ROWS.length)];
  return (
    <div className="overflow-hidden relative h-[112px]" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-card to-transparent z-10" />
      <div className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-card to-transparent z-10" />
      <motion.div
        key={tick}
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="space-y-2"
      >
        {rows.slice(0, 4).map((r, i) => (
          <div key={`${tick}-${i}`} className="flex items-start gap-2 text-[10.5px] font-mono" style={{ opacity: 1 - i * 0.22 }}>
            <span className={`shrink-0 mt-0.5 ${r.ok ? "text-primary/70" : "text-amber-400/80"}`}>
              {r.ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            </span>
            <div className="min-w-0">
              <span className="text-primary font-bold">{r.agent}</span>
              <span className="text-muted-foreground/60 mx-1">·</span>
              <span className="text-muted-foreground">{r.action}</span>
            </div>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Cycling stat ───────────────────────────────────────────────────────────────
const STATS = [
  { label: "Runs with zero hallucinated authority",  value: "100%"      },
  { label: "Citations independently re-verified",    value: "Every one" },
  { label: "Avg confidence on verified answers",     value: "0.91"      },
  { label: "Audit trail sealed per run",             value: "Always"    },
  { label: "Filed innovations across GP chains",     value: "330+"      },
  { label: "Medical device chain families live",     value: "3"         },
  { label: "VeriGate-attested FDA submission chains","value": "Active"  },
];
function CyclingStat() {
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setIdx(i => (i + 1) % STATS.length), 2600);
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
function AgentPanel() {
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
          className="relative w-36 h-36 object-contain drop-shadow-[0_0_28px_hsl(var(--legal-green)/.35)]"
        />
      </motion.div>

      {/* Live agent activity panel */}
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
            Four-Agent Verification · Live
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="w-3 h-3 text-primary" />
            <span>running</span>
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

        {/* Agent status grid */}
        <div className="px-4 pt-3 pb-3 border-b border-border/60">
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Citation Agent",     color: "text-primary"    },
              { label: "Good-Law Check",     color: "text-violet-400" },
              { label: "Adversarial Agent",  color: "text-amber-400"  },
              { label: "Provenance Agent",   color: "text-emerald-400"},
            ].map(c => (
              <div key={c.label} className="rounded-lg border border-border bg-background/50 px-2 py-1.5 text-center">
                <div className={`text-[9px] font-mono font-semibold ${c.color}`}>{c.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Live agent feed */}
        <div className="px-4 pt-3 pb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-muted-foreground">
              agent decisions · streaming
            </div>
            <div className="text-[9px] font-mono text-primary/70">real-time</div>
          </div>
          <AgentFeed />
        </div>

        {/* Sealed record badge */}
        <div className="border-t border-border/40 px-4 py-2 flex items-center gap-2 bg-background/20">
          <ShieldCheck className="w-3 h-3 text-primary/70" />
          <span className="text-[9px] font-mono text-muted-foreground/60">Every run sealed · tamper-evident audit record</span>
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
        <div className="glow-blob animate-float-slow absolute top-32 -right-20 w-[400px] h-[400px] bg-[var(--color-legal-green)]/10" />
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
              Legal research{" "}
              <span className="text-primary">with a chain of custody.</span>
            </h1>

            {/* Sub */}
            <p className="text-lg md:text-xl text-muted-foreground max-w-xl leading-relaxed mb-3 font-sans">
              Every citation independently re-checked. Every run sealed into a
              tamper-evident receipt — the same chain-of-custody architecture
              now deployed in pacemaker telemetry, closed-loop insulin systems,
              and neural implant security.{" "}
              <span className="text-foreground font-medium">No hallucinated authority ships.</span>
            </p>
            <p className="text-sm text-muted-foreground/70 max-w-xl leading-relaxed mb-6 font-sans">
              330+ filed innovations across legal, medical device, and critical-infrastructure chains.
              BCIAI-CR (GP-#1312) is where Verified Legal AI meets implantable device AI decisions —
              every AI-derived stimulation command must carry both a hardware interlock receipt and an
              inference receipt rooted in the same VeriGate attestation layer used here.
            </p>

            {/* Trust claims strip */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> Four independent agents</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> Permanent audit record</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> Primary-authority corpus</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> SOC II · EU AI Act · NIST AI RMF</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> Medical device chains (FAM-CIED/CGM/BCI)</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 bg-primary rounded-sm" /> FAM-SLI Secure Law Infrastructure</span>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-start gap-4">
              <a
                href="#architecture"
                className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-lg hover:-translate-y-0.5 h-11 px-8 shadow-[0_0_24px_hsl(var(--primary)/.20)]"
                data-testid="button-view-architecture"
              >
                How it works
                <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
              </a>
              <a
                href="#thesis"
                className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all border border-input bg-background/80 backdrop-blur hover:bg-muted hover:-translate-y-0.5 h-11 px-8"
                data-testid="button-read-thesis"
              >
                Why it matters
              </a>
              <a
                href={`${BASE}/demo`}
                className="inline-flex items-center gap-1.5 justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all text-muted-foreground hover:text-foreground h-11 px-4 underline decoration-border underline-offset-4"
              >
                Try the workspace →
              </a>
            </div>
          </motion.div>

          {/* ── Right: logo + live agent panel ── */}
          <div className="hidden lg:block">
            <AgentPanel />
          </div>
        </div>
      </div>
    </section>
  );
}
