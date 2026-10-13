import { Link } from "wouter";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { KojieLogo } from "@/components/Logo";
import SiteMeta from "@/components/SiteMeta";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import {
  CheckCircle2, Shield, ArrowRight, BrainCircuit, Activity, Lock, Layers,
  ThumbsUp, Gauge, Sigma, Radio, Briefcase, Sparkles, Sprout, ShieldCheck, Truck,
  GraduationCap, BookOpen, Server,
} from "lucide-react";

// FAQ — text kept verbatim in sync with the FAQPage JSON-LD in index.html.
const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "Is Kojie Talent Scout free to use?",
    a: "Yes. Browsing the aggregated job board and publishing your own postings are free and require no account. The Lead Finder and Pipeline tools require sign-in to protect shared Apollo and Hunter API credits.",
  },
  {
    q: "Which job boards does Kojie Talent Scout aggregate?",
    a: "It aggregates public board APIs from Greenhouse, Lever, Workable, SmartRecruiters, and Ashby, alongside roles posted directly by recruiters using the platform.",
  },
  {
    q: "What does the AI scout do?",
    a: "The scout surfaces candidates for your role, drafts the first outreach touch, and learns from your accept/reject feedback. The agent loop handles board aggregation, posting, and Apollo/Hunter-backed lead finding — with automated outreach continuously improving from your feedback.",
  },
  {
    q: "How does sign-in affect my recruiting data?",
    a: "Unauthenticated visitors get a stable browser-scoped UUID as a recruiting session key. When you sign in with Clerk, the session key becomes clerk-<userId>, so your Lead Finder and Pipeline data follow your account across devices.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
//  Home — animated landing.
//
//  The page used to be a static stack of centered sections. This version
//  keeps every word of the copy (the Gilbert thesis is the product), but
//  breaks the centered rhythm with an asymmetric hero, a live "intelligent
//  layer" console, and an ambient animated background. The Greek-letter
//  Truth Sequence strip is a deliberate hat-tip to sovereign144.com (the
//  sister property whose math vocabulary we share) — attributed at the
//  bottom of the strip, not stolen.
// ─────────────────────────────────────────────────────────────────────────────

// ── Ambient background — vivid neon orbs + grid overlay ─────────────────────
function AmbientBackground() {
  const reduce = useReducedMotion();
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
      {/* Grid */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,229,255,.8) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,.8) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse at 50% 20%, black 20%, transparent 70%)",
        }}
      />
      {/* Cyan top-left */}
      <motion.div
        className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full blur-[140px]"
        style={{ background: "rgba(0,229,255,0.18)" }}
        animate={reduce ? undefined : { x: [0, 80, 0], y: [0, 40, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Gold right */}
      <motion.div
        className="absolute top-1/4 right-[-160px] w-[600px] h-[600px] rounded-full blur-[130px]"
        style={{ background: "rgba(242,169,0,0.14)" }}
        animate={reduce ? undefined : { x: [0, -60, 0], y: [0, 70, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Violet bottom */}
      <motion.div
        className="absolute bottom-[-200px] left-1/3 w-[580px] h-[580px] rounded-full blur-[130px]"
        style={{ background: "rgba(139,92,246,0.14)" }}
        animate={reduce ? undefined : { x: [0, 40, 0], y: [0, -40, 0] }}
        transition={{ duration: 30, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Extra cyan accent center-top */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[300px] rounded-full blur-[120px]"
        style={{ background: "rgba(0,229,255,0.08)" }}
      />
    </div>
  );
}

// ── BPM pulse — 144 BPM = 416ms per beat, sovereign144's tempo. ─────────────
function BpmPulse() {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-primary/90">
      <motion.span
        className="inline-block w-2 h-2 rounded-full bg-primary"
        animate={reduce ? undefined : { opacity: [1, 0.25, 1], scale: [1, 0.7, 1] }}
        transition={reduce ? undefined : { duration: 0.416, repeat: Infinity, ease: "easeInOut" }}
      />
      <span>144 BPM · truth algorithm</span>
    </div>
  );
}

// ── Live weight ledger feed — scrolls upward. ───────────────────────────────
const LEDGER_ROWS = [
  { delta: "+0.15", tag: "SMR experience", scout: "Sr. Reactor Engineer", color: "text-primary" },
  { delta: "−0.10", tag: "Aerospace ≠ Nuclear", scout: "Sr. Reactor Engineer", color: "text-destructive" },
  { delta: "+0.22", tag: "MARSSIM survey", scout: "D&D Project Lead", color: "text-primary" },
  { delta: "+0.08", tag: "DOE Q clearable", scout: "Site Safety Officer", color: "text-primary" },
  { delta: "−0.18", tag: "no nuclear history", scout: "D&D Project Lead", color: "text-destructive" },
  { delta: "+0.31", tag: "hospitalist · float", scout: "Tri-State Hospitalist", color: "text-primary" },
  { delta: "+0.12", tag: "ICS/OT controls", scout: "Plant Cyber Lead", color: "text-primary" },
];
function LedgerFeed() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick((t) => t + 1), 1850);
    return () => clearInterval(id);
  }, [reduce]);
  const rows = [...LEDGER_ROWS.slice(tick % LEDGER_ROWS.length), ...LEDGER_ROWS.slice(0, tick % LEDGER_ROWS.length)];
  return (
    <div className="overflow-hidden relative h-[132px]" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-card to-transparent z-10" />
      <div className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-card to-transparent z-10" />
      <motion.div
        key={tick}
        initial={{ y: 22, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="space-y-1.5"
      >
        {rows.slice(0, 4).map((r, i) => (
          <div
            key={`${tick}-${i}`}
            className="flex items-baseline justify-between gap-3 text-[11.5px] font-mono"
            style={{ opacity: 1 - i * 0.22 }}
          >
            <div className="flex items-baseline gap-2 min-w-0">
              <span className={`${r.color} font-bold w-12 shrink-0`}>{r.delta}</span>
              <span className="text-foreground/90 truncate">[{r.tag}]</span>
            </div>
            <span className="text-muted-foreground/70 text-[10px] truncate max-w-[40%]">→ {r.scout}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── BEM cell mini-grid — Gilbert's 6 cells; one highlights per beat. ────────
const BEM_CELLS = [
  { code: "K", label: "Knowledge", row: "I" },
  { code: "C", label: "Capacity", row: "I" },
  { code: "M", label: "Motives", row: "I" },
  { code: "I", label: "Information", row: "E" },
  { code: "T", label: "Tools", row: "E" },
  { code: "E", label: "Incentives", row: "E" },
];
function BemMatrix() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(3);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setActive((a) => (a + 1) % BEM_CELLS.length), 1400);
    return () => clearInterval(id);
  }, [reduce]);
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {BEM_CELLS.map((c, i) => {
        const isEnv = c.row === "E";
        const on = i === active;
        return (
          <motion.div
            key={c.code}
            animate={{
              borderColor: on ? (isEnv ? "rgba(242,169,0,0.9)" : "rgba(0,229,255,0.9)")
                              : "rgba(255,255,255,0.10)",
              backgroundColor: on ? (isEnv ? "rgba(242,169,0,0.14)" : "rgba(0,229,255,0.12)")
                                 : "rgba(255,255,255,0.02)",
            }}
            transition={{ duration: 0.35 }}
            className="rounded-md border px-2 py-1.5"
          >
            <div className={`text-[10px] font-mono tracking-widest ${isEnv ? "text-gold" : "text-primary"}`}>
              {c.code} · {isEnv ? "ENV" : "IND"}
            </div>
            <div className="text-[10.5px] text-foreground/80 truncate">{c.label}</div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ── Intelligent layer panel — the right side of the hero. ───────────────────
function IntelligentLayerPanel() {
  // Cycle which term of the equation is "lit". Gives the math a heartbeat
  // without changing its meaning. Three terms: W, A, B.
  const reduce = useReducedMotion();
  const [litTerm, setLitTerm] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setLitTerm((t) => (t + 1) % 3), 1200);
    return () => clearInterval(id);
  }, [reduce]);
  const term = (idx: number, content: React.ReactNode) => (
    <motion.span
      animate={{
        color: litTerm === idx ? "#f2a900" : "rgba(255,255,255,0.98)",
        textShadow: litTerm === idx ? "0 0 18px rgba(242,169,0,0.55)" : "0 0 0 rgba(0,0,0,0)",
      }}
      transition={{ duration: 0.4 }}
      className="font-display italic"
    >
      {content}
    </motion.span>
  );

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 24 }}
      animate={reduce ? undefined : { opacity: 1, y: 0 }}
      transition={reduce ? undefined : { duration: 0.7, delay: 0.15 }}
      className="relative rounded-2xl overflow-hidden"
      style={{
        border: "1px solid rgba(0,229,255,0.20)",
        background: "rgba(5,14,28,0.85)",
        backdropFilter: "blur(16px)",
        boxShadow: "0 0 60px rgba(0,229,255,0.06), 0 30px 80px -30px rgba(0,0,0,0.9)",
      }}
    >
      {/* Top status bar */}
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5 bg-background/40">
        <BpmPulse />
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-white/55">
          <Radio className="w-3 h-3" />
          <span>scoring layer · live</span>
        </div>
      </div>

      {/* Worthy-performance kernel — Gilbert (1978), exact.
          W, A, B are defined inline; the lit-term animation walks them in
          order so each symbol gets a visual definition pass. Cohort-level
          aggregation (Ω) is shown separately in TruthSequenceStrip below. */}
      <div className="px-5 pt-6 pb-5 border-b border-border/60">
        <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-white/55 mb-3 inline-flex items-center gap-1.5">
          <Sigma className="w-3 h-3 text-gold" />
          auditable math · worthy-performance kernel
        </div>
        <div className="text-3xl md:text-[2.1rem] font-display leading-tight tracking-tight">
          {term(0, <>W</>)} <span className="text-foreground/40">=</span>{" "}
          {term(1, <>A</>)} <span className="text-foreground/40">/</span>{" "}
          {term(2, <>B</>)}
        </div>
        <p className="text-[11px] font-mono text-white/60 mt-3 leading-relaxed">
          <span className="text-foreground/95">W</span> &mdash; worthy performance ·{" "}
          <span className="text-foreground/95">A</span> &mdash; accomplishments ($) ·{" "}
          <span className="text-foreground/95">B</span> &mdash; behavior cost ($), <span className="text-foreground/95">B&nbsp;&gt;&nbsp;0</span>.
          Both numerator and denominator are dollars on the same recruiter ledger,
          so W is dimensionless &mdash; a pure value-per-cost ratio.
          Gilbert, <em>Human Competence</em> (1978).
        </p>
      </div>

      {/* BEM mini-grid */}
      <div className="px-5 pt-4 pb-5 border-b border-border/60">
        <div className="flex items-center justify-between mb-2.5">
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-white/55">
            BEM · six engineered cells
          </div>
          <div className="text-[10px] font-mono text-white/40">~75% env · ~25% ind</div>
        </div>
        <BemMatrix />
      </div>

      {/* Live ledger feed */}
      <div className="px-5 pt-4 pb-5">
        <div className="flex items-center justify-between mb-2.5">
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-white/55">
            weight ledger · streaming
          </div>
          <div className="text-[10px] font-mono text-primary/80">+ A · − A</div>
        </div>
        <LedgerFeed />
      </div>
    </motion.div>
  );
}

// ── Truth Sequence strip — sovereign144 hat-tip, gold serif. ────────────────
function TruthSequenceStrip() {
  const reduce = useReducedMotion();
  return (
    <section className="relative border-y border-gold/25 bg-gradient-to-r from-background via-card/60 to-background py-12 px-6 overflow-hidden">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 opacity-30 pointer-events-none"
        animate={reduce ? undefined : { backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
        transition={reduce ? undefined : { duration: 24, repeat: Infinity, ease: "linear" }}
        style={{
          backgroundImage:
            "linear-gradient(90deg, transparent 0%, rgba(242,169,0,0.18) 50%, transparent 100%)",
          backgroundSize: "200% 100%",
        }}
      />
      <div className="max-w-5xl mx-auto text-center relative z-10">
        <div className="text-[10px] font-mono uppercase tracking-[0.35em] text-gold/80 mb-4">
          The Truth Sequence — cohort aggregation
        </div>
        {/* Ω = (1/N) · Σᵢ (Φ_W · R · Ψ_B · δ_A)ᵢ
            Each term is a *factor of the worthy-performance kernel W = A/B*,
            evaluated per ledger entry i and averaged over N entries. Every
            symbol is defined directly below — undefined symbols are not
            "flawless math." */}
        <div className="font-display text-3xl md:text-5xl text-foreground leading-tight inline-flex items-center justify-center gap-3 flex-wrap">
          <span className="gold-text">Ω</span>
          <span className="text-foreground/40">=</span>
          <span className="inline-flex items-center text-[0.55em] mr-1" aria-hidden="true">
            <span className="flex flex-col items-center leading-none">
              <span className="block">1</span>
              <span className="block border-t border-foreground/50 mt-0.5 pt-0.5">N</span>
            </span>
          </span>
          <span className="text-foreground/70">·</span>
          <span className="font-sans">Σ</span>
          <sub className="text-[0.45em] -ml-1 text-muted-foreground">i=1..N</sub>
          <span className="text-foreground/40">(</span>
          <span>
            Φ<sub className="text-[0.5em] gold-text">W</sub>
            <span className="text-foreground/70 mx-1">·</span>
            R
            <span className="text-foreground/70 mx-1">·</span>
            Ψ<sub className="text-[0.5em] gold-text">B</sub>
            <span className="text-foreground/70 mx-1">·</span>
            δ<sub className="text-[0.5em] gold-text">A</sub>
          </span>
          <span className="text-foreground/40">)</span>
          <sub className="text-[0.45em] -ml-1 text-muted-foreground">i</sub>
        </div>
        <p className="mt-4 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
          Worthy performance, summed over the cohort and normalized by size
        </p>
        {/* Symbol legend — required so the equation is actually readable.
            Each row defines one symbol with units. Dimensional check:
              Φ_W [1] · R [1] · Ψ_B [1/$] · δ_A [$]  ⇒  per-entry product is dimensionless,
              so (1/N) · Σ of dimensionless terms ⇒ Ω is dimensionless. ✓ */}
        <div className="mt-5 max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-left text-[11.5px] font-mono">
          <div><span className="gold-text">Ω</span> &nbsp;cohort fitness · dimensionless</div>
          <div><span className="gold-text">N</span> &nbsp;ledger entry count · integer, N ≥ 1</div>
          <div><span className="gold-text">Φ<sub>W</sub></span> &nbsp;worthy-evidence weight, entry i · ∈ [0,1]</div>
          <div><span className="gold-text">R</span> &nbsp;recency factor · exp decay, t½ = 12 mo, ∈ (0,1]</div>
          <div><span className="gold-text">Ψ<sub>B</sub></span> &nbsp;behavior-cost reciprocal · 1 / B<sub>i</sub>, units 1/$</div>
          <div><span className="gold-text">δ<sub>A</sub></span> &nbsp;accomplishment increment · A<sub>i</sub>, $ &nbsp;(B<sub>i</sub> &gt; 0)</div>
        </div>
        <p className="mt-5 text-[11px] text-muted-foreground/70 max-w-3xl mx-auto">
          Ω is the recency-weighted, size-normalized aggregation of the
          worthy-performance kernel <span className="text-foreground/90">W = A/B</span> across a candidate cohort.
          Larger Ω &rarr; the cohort generates more accomplishment per unit behavior cost.
          Math vocabulary shared with{" "}
          <a href="https://sovereign144.com" target="_blank" rel="noreferrer" className="text-gold hover:underline">
            sovereign 144
          </a>
          {" "}— our sister truth-algorithm property. Talent Scout binds Ω to a recruiter's actual A/B ledger.
        </p>
      </div>
    </section>
  );
}

// ── Section reveal helper. ──────────────────────────────────────────────────
const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.6, ease: "easeOut" },
} as const;

// ── Partner welcome — VirtuoCFO onboarding band. ───────────────────────────
// An honest, warm welcome for a new recruiting partner. Company facts are
// limited to what is publicly verifiable: VirtuoCFO is a founder-led
// Dardanelle, Arkansas trucking-finance firm ("Trucking Accounting Experts"),
// CEO Randy Moore, operating since 2021. We deliberately do NOT invent a bio,
// credentials, or accomplishments for Ivan beyond the role we were given
// (incoming CFO) — STRICT-HONESTY. SOC 2 / ISO 27001 are named as control
// baselines we engineer toward, not certifications we claim to hold.
function PartnerWelcomeCard() {
  const features = [
    {
      icon: Sprout,
      title: "Built for what matters",
      body: "We're driven to make a difference with AI across critical infrastructure and agriculture — the systems everything else runs on.",
    },
    {
      icon: ShieldCheck,
      title: "Security from the baseline up",
      body: "Cybersecurity is engineered in from the foundation, not bolted on last — built toward SOC 2 and ISO 27001 control baselines.",
    },
    {
      icon: Truck,
      title: "Driver sourcing, ready to run",
      body: "Driver scouts are live: large-vehicle experience, F endorsement, customer-service skills, day-shift capable, and a clean record.",
    },
  ];
  return (
    <section className="py-16 px-6 border-y border-gold/25 bg-gradient-to-br from-card/70 via-background to-card/40 overflow-hidden">
      <motion.div {...reveal} className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-gold/30 bg-card/60 backdrop-blur p-8 md:p-12 relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-gold/10 blur-[120px] pointer-events-none" />
          <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-14 relative z-10">
            {/* Left — the welcome */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-gold/40 bg-gold/10 text-gold text-[11px] font-mono uppercase tracking-[0.18em] mb-6">
                <Sparkles className="w-3.5 h-3.5" />
                New partner · Welcome aboard
              </div>
              <h2 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">
                Welcome to the team, <span className="text-gold">VirtuoCFO</span>.
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-5">
                A warm welcome to <span className="text-foreground font-medium">Ivan</span>, VirtuoCFO's
                incoming Chief Financial Officer, and to <span className="text-foreground font-medium">Randy Moore</span>,
                founder and CEO — to the AI recruiter app we're building together. You picked a good
                day to join: we already know what we do well, and we're genuinely excited for the
                challenge ahead, at the level few are called to.
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                VirtuoCFO are the Trucking Accounting Experts — a founder-led firm in Dardanelle,
                Arkansas running the full back office for the transportation industry: payroll,
                bookkeeping, controller, and fractional-CFO work, built since 2021 on direct,
                founder-to-client relationships.
              </p>
              <a
                href="https://virtuocfo.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
              >
                virtuocfo.com
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
            {/* Right — what we're building together */}
            <div className="space-y-4">
              {features.map((f) => (
                <div key={f.title} className="flex items-start gap-3 rounded-xl border border-border bg-background/50 p-4">
                  <div className="shrink-0 w-9 h-9 rounded-lg bg-primary/10 border border-primary/25 flex items-center justify-center">
                    <f.icon className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium text-sm mb-0.5">{f.title}</div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{f.body}</p>
                  </div>
                </div>
              ))}
              <Link href="/jobs">
                <Button variant="outline" size="sm" className="w-full bg-card mt-1 group">
                  <Briefcase className="mr-2 w-4 h-4" />
                  Browse open roles
                  <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

// ── BFS AI Services Featured Partner card ──────────────────────────────────
function BrownAiPartnerCard() {
  const pillars = [
    {
      icon: BookOpen,
      title: "AI-Governed Federal Deployment",
      body: "4-phase service delivery — Deploy · Harden · Measure · Expand — built for DOE and NRC program offices with Guardian Posse's cryptographic receipt chain.",
    },
    {
      icon: ShieldCheck,
      title: "CMMC · FedRAMP · FISMA",
      body: "Every deployment maps to an evidence requirement. Program offices receive cryptographic receipts and compliance documentation — not just reports.",
    },
    {
      icon: Server,
      title: "On-Prem & Air-Gap Ready",
      body: "SpiderClaw + Guardian Posse stack deployed locally — no cloud dependency, no data egress, fully offline compliance monitoring.",
    },
  ];
  return (
    <section className="py-16 px-6 border-y border-cyan-500/20 bg-gradient-to-br from-cyan-500/5 via-background to-card/40 overflow-hidden">
      <motion.div {...reveal} className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-cyan-500/30 bg-card/60 backdrop-blur p-8 md:p-12 relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-cyan-500/10 blur-[120px] pointer-events-none" />
          <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-14 relative z-10">
            {/* Left — the partnership story */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 text-cyan-400 text-[11px] font-mono uppercase tracking-[0.18em] mb-6">
                <GraduationCap className="w-3.5 h-3.5" />
                Featured Partner · AI Services
              </div>
              <h2 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">
                <span className="text-cyan-400">BFS AI Services</span> — Federal AI Deployment
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-5">
                Brown Federal Services deploys AI-governed solutions directly into DOE program offices
                and nuclear D&amp;D sites — MARSSIM surveys, radiation telemetry, and project controls,
                all sealed by Guardian Posse's cryptographic receipt chain. Every deployment
                CMMC, FedRAMP, FISMA-ready and offline-capable from day one.
              </p>
              {/* Stat strip */}
              <div className="flex flex-wrap gap-3 mb-6">
                {[
                  { n: "4",       label: "Phases" },
                  { n: "DOE",     label: "· NRC" },
                  { n: "CMMC",    label: "L1 + L2" },
                  { n: "FedRAMP", label: "+ FISMA" },
                ].map(s => (
                  <div key={s.label} className="flex flex-col items-center px-3 py-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 min-w-[64px]">
                    <span className="text-base font-bold text-cyan-300 leading-none">{s.n}</span>
                    <span className="text-[10px] font-mono text-cyan-300/70 mt-0.5">{s.label}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/brown-ai"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold rounded-lg hover:bg-cyan-500/30 transition-all text-sm">
                  Partner deployment story <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="https://brownfederalservices.com"
                  target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 border border-border text-muted-foreground font-bold rounded-lg hover:text-foreground transition-all text-sm"
                >
                  brownfederalservices.com ↗
                </a>
              </div>
            </div>
            {/* Right — three pillars */}
            <div className="space-y-4">
              {pillars.map((p) => (
                <div key={p.title} className="flex items-start gap-3 rounded-xl border border-cyan-500/15 bg-background/50 p-4">
                  <div className="shrink-0 w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center">
                    <p.icon className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div>
                    <div className="font-medium text-sm mb-0.5">{p.title}</div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{p.body}</p>
                  </div>
                </div>
              ))}
              <a
                href="https://brownfederalservices.com"
                target="_blank" rel="noreferrer"
              >
                <Button variant="outline" size="sm" className="w-full bg-card mt-1 group border-cyan-500/25 text-cyan-400 hover:text-cyan-300 hover:border-cyan-400/40">
                  <BookOpen className="mr-2 w-4 h-4" />
                  BFS AI Services offering
                  <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </a>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title="Kojie Talent Scout — Open Jobs for Career Changers, Veterans & Specialists"
        description="All backgrounds are welcome to explore and apply: career changers, veterans, and experienced specialists. Browse open roles in nuclear, medical, cleared and technical fields; each job lists its own qualifications. AI candidate sourcing built on The Worthy Lattice — a math-to-keyword ontology (W=A/B + Gilbert's BEM rubric + ACORN accomplishment gate) that scores recruits the same way across every vertical. Starter scouts ship for nuclear D&D, reactor engineering, ICS cybersecurity, and medical. Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, Ashby."
        path="/"
        keywords="Worthy Lattice recruiting, Worthy-Performance Ontology, behavior engineering model recruiting, BEM rubric hiring, ACORN test recruiter, Thomas Gilbert performance engineering, Gilbert worthy performance, W=A/B recruiting, competency ontology software, skills ontology recruiting, AEDT-compliant recruiting, NYC LL144 hiring tool, EU AI Act recruiting, nuclear engineering recruiting, MARSSIM surveyor jobs, DCGL release criteria, DOE EM contractor hiring, 10 CFR 50 design basis hiring, SMR talent pipeline, reactor engineer jobs, ICS cybersecurity engineer jobs, OT cybersecurity hiring, IEC 62443 engineer, NIST CSF 2.0 jobs, 10 CFR 73.54 hiring, physician recruiter software, hospitalist sourcing tool, NP PA recruiting platform, locum tenens AI, multi-vertical recruiting platform, public job board aggregator, Greenhouse Lever Workable SmartRecruiters Ashby aggregator, AI recruiting agent, Apollo Hunter sourcing, decommissioning workforce planning"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie.works", item: "https://kojie.works/" },
              { "@type": "ListItem", position: 2, name: "Talent Scout", item: "https://kojie.works/talent-scout/" },
            ],
          },
        ]}
      />
      {/* Nav */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/">
            <KojieLogo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            {/* Bundle link — surfaces the cross-sell page so demo visitors
                find it without typing the URL. Mono-uppercase to read as
                a navigational signpost, not another CTA. */}
            <Link
              href="/compliance-and-cleared-hiring"
              className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-gold/85 hover:text-gold transition-colors"
              title="CMMC compliance + cleared hiring on one MSA"
            >
              <Shield className="w-3 h-3" />
              Bundle · CMMC + Hiring
            </Link>
            {/* Job Board — public, no sign-in required. Surfaced in the nav so
                candidates can find and browse open roles straight from the
                landing page (browsing is open; "Find people" still gates on
                sign-in to protect enrichment credits). */}
            <Link href="/jobs" className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-white/65 hover:text-white transition-colors">
              <Briefcase className="w-3.5 h-3.5" />
              Job Board
            </Link>
            <Link href="/how-it-works" className="text-sm font-medium text-white/65 hover:text-white transition-colors">
              How it works
            </Link>
            <Link href="/sign-in" className="text-sm font-medium text-white/65 hover:text-white transition-colors">
              Sign in
            </Link>
            <Link href="/sign-in">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-16">
        {/* Section 1: Hero — asymmetric, left copy + right live intelligent layer. */}
        <section className="relative py-20 md:py-28 px-6 overflow-hidden">
          <AmbientBackground />

          <div className="max-w-7xl mx-auto grid lg:grid-cols-[1.05fr_0.95fr] gap-12 lg:gap-16 items-center relative z-10">
            {/* Left column — copy + CTAs, left-aligned to break the centered feel. */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className="text-left"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium mb-7"
                style={{ border: "1px solid rgba(0,229,255,0.45)", background: "rgba(0,229,255,0.10)", color: "#00E5FF", boxShadow: "0 0 20px rgba(0,229,255,0.08)" }}>
                <BrainCircuit className="w-4 h-4" />
                <span>All backgrounds welcome · nuclear, medical &amp; cleared roles</span>
              </div>

              <h1 className="text-5xl md:text-6xl lg:text-7xl font-display font-bold mb-6 leading-[1.05]">
                Find the 5 who fit.{" "}
                <span className="block">Not the 500</span>
                <span className="gold-text italic relative inline-block">
                  who don't.
                  <motion.span
                    aria-hidden="true"
                    className="absolute -bottom-2 left-0 h-[3px] bg-gold/70 rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: "100%" }}
                    transition={{ duration: 1.2, delay: 0.6, ease: "easeOut" }}
                  />
                </span>
              </h1>

              <p className="text-lg text-white/75 mb-7 font-sans leading-relaxed max-w-xl">
                Generic tools return keyword matches. Nuclear D&amp;D projects stall because recruiters can't
                tell a MARSSIM surveyor from a radiation worker. Hospitalist slots stay open for months because
                sourcing tools don't know what "float-capable" actually means. Cleared roles sit unfilled
                because no one scoped the search right the first time.
                {" "}<span className="text-[#00E5FF] font-medium">Kojie Talent Scout</span> was built for
                exactly these verticals — sourcing, staging, and scoring candidates by what they've actually
                accomplished, so you place the right person and stop burning credits on the wrong ones.
              </p>

              <p className="text-base text-white/70 mb-7 max-w-xl leading-relaxed" data-testid="text-welcome-home">
                Exploring a new field? Career changers, veterans, and experienced specialists are all
                welcome to browse open roles and apply. Every job lists its own qualifications, so you
                can see what each role asks for. Availability of roles varies and no outcome is guaranteed.
              </p>

              {/* Vertical chips — now real <Link>s into the four launched
                  vertical landing pages so crawlers and humans both hop
                  through. The dashed "your vertical" chip stays static. */}
              <div className="flex flex-wrap gap-2 mb-8">
                <Link href="/vertical/nuclear-dd">
                  <span className="text-xs rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 px-3 py-1 cursor-pointer transition-colors">Nuclear D&amp;D</span>
                </Link>
                <Link href="/vertical/medical">
                  <span className="text-xs rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 px-3 py-1 cursor-pointer transition-colors">Medical</span>
                </Link>
                <Link href="/vertical/reactor-engineering">
                  <span className="text-xs rounded-full border border-white/20 bg-white/[0.04] text-white/70 hover:bg-white/[0.08] hover:text-white hover:border-[#00E5FF]/40 px-3 py-1 cursor-pointer transition-colors">Reactor Engineering</span>
                </Link>
                <Link href="/vertical/ics-cybersecurity">
                  <span className="text-xs rounded-full border border-white/20 bg-white/[0.04] text-white/70 hover:bg-white/[0.08] hover:text-white hover:border-[#00E5FF]/40 px-3 py-1 cursor-pointer transition-colors">ICS cybersecurity</span>
                </Link>
                <span className="text-xs rounded-full border border-dashed border-white/15 bg-white/[0.02] text-white/40 px-3 py-1">+ your vertical</span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                <Link href="/sign-in">
                  <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-base px-8 h-14 w-full sm:w-auto group">
                    Open my Scorecard
                    <ArrowRight className="ml-2 w-5 h-5 transition-transform group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link href="/jobs" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="outline"
                    className="text-base px-8 h-14 bg-card w-full sm:w-auto group"
                  >
                    <Briefcase className="mr-2 w-5 h-5" />
                    Browse open roles
                  </Button>
                </Link>
              </div>
            </motion.div>

            {/* Right column — Guardian Posse logo + live intelligent layer console. */}
            <div className="relative flex flex-col items-center gap-8">
              {/* Guardian Posse logo — fills the visual dead space above the panel */}
              <motion.div
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.9, delay: 0.3, ease: "easeOut" }}
                className="relative flex items-center justify-center"
              >
                <div className="absolute inset-0 rounded-full blur-3xl bg-primary/10 scale-90 pointer-events-none" />
                <div className="relative flex items-center justify-center gap-4 sm:gap-6" data-testid="cobrand-hero">
                  <img
                    src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                    alt="Guardian Posse"
                    className="w-28 h-28 sm:w-36 sm:h-36 md:w-40 md:h-40 object-contain"
                  />
                  <span aria-hidden="true" className="h-16 w-px bg-white/20" />
                  <img
                    src={`${import.meta.env.BASE_URL}brown-federal-services-logo.png`}
                    alt="Brown Federal Services"
                    data-testid="img-bfs-logo"
                    className="w-40 sm:w-52 md:w-56 h-auto object-contain rounded-lg bg-black"
                  />
                </div>
              </motion.div>
              <IntelligentLayerPanel />
            </div>
          </div>
        </section>

        {/* Partner welcome — VirtuoCFO onboarding (Ivan + Randy). */}
        <PartnerWelcomeCard />
        <BrownAiPartnerCard />

        {/* Section 2: Truth Sequence (sovereign144 hat-tip) */}
        <TruthSequenceStrip />

        {/* Section 3: Accomplishment ledger strip */}
        <section className="border-b py-6 px-6" style={{ borderColor: "rgba(0,229,255,0.10)", background: "rgba(5,14,28,0.60)" }}>
          <div className="max-w-7xl mx-auto flex flex-wrap justify-center gap-8 md:gap-16 text-sm font-mono text-white/65">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-primary" />
              <span>Accomplishments &gt; activity</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              <span>Every verified contact shows its source</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              <span>No conversation opened without your click</span>
            </div>
          </div>
        </section>

        {/* Section 4: The Philosophy */}
        <section id="how-it-works" className="py-24 px-6 bg-background relative">
          <div className="max-w-7xl mx-auto">
            <motion.div {...reveal} className="mb-16 md:text-center max-w-3xl mx-auto">
              <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">Engineer the ratio, not the activity.</h2>
              <p className="text-lg text-white/70 leading-relaxed">
                Gilbert (1978): worthy performance is the value of accomplishments produced divided by the
                cost of producing them. Talent Scout names the noun for every action — a verified contact,
                a staged candidate, a learned weight, an opened conversation — and shows you the ledger live.
              </p>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  icon: <Activity className="w-6 h-6 text-primary" />,
                  ring: "bg-primary/10",
                  title: "Verified contacts, not \"searches\"",
                  body: "Apollo and Hunter enrichment, scored by email confidence. The accomplishment is the contact you can write to today — not the query that found them. Lead Finder is live; scheduled background sourcing is in build.",
                },
                {
                  icon: <BrainCircuit className="w-6 h-6 violet-text" />,
                  ring: "bg-violet/10",
                  title: "Learned weights, not \"feedback\"",
                  body: "Every accept / reject is captured as a numbered weight that survives the session and steers the next batch. The weight ledger is the durable artifact — your taste, written down in a form the agent can read back.",
                },
                {
                  icon: <Layers className="w-6 h-6 gold-text" />,
                  ring: "bg-gold/10",
                  title: "Opened conversations, not \"sends\"",
                  body: "A draft is an activity; an opened conversation is an accomplishment. Every outreach is drafted from the candidate's public profile, reviewed by you, and sent only on your explicit click. Resend is connected; the drafting prompt is next.",
                },
              ].map((c, i) => (
                <motion.div
                  key={c.title}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: 0.55, delay: i * 0.1, ease: "easeOut" }}
                  whileHover={{ y: -4 }}
                  className="glass-panel p-8 rounded-xl transition-shadow hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.35)]"
                  style={{ border: "1px solid rgba(0,229,255,0.14)" }}
                >
                  <div className={`w-12 h-12 rounded-lg ${c.ring} flex items-center justify-center mb-6`}>
                    {c.icon}
                  </div>
                  <h3 className="text-xl font-display font-bold mb-3">{c.title}</h3>
                  <p className="text-white/65 font-sans leading-relaxed">{c.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 5: Deep Dive - Learning from Feedback */}
        <section className="py-24 px-6 bg-card border-t border-border overflow-hidden">
          <div className="max-w-7xl mx-auto">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <motion.div
                initial={{ opacity: 0, x: -40 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="order-2 lg:order-1"
              >
                <div className="relative rounded-2xl border border-border bg-background p-8 shadow-2xl">
                  <div className="absolute -top-4 -right-4 w-24 h-24 bg-violet/20 blur-2xl rounded-full pointer-events-none" />
                  <div className="space-y-6 relative z-10">
                    <div className="flex items-center justify-between border-b border-border pb-4">
                      <div className="font-mono text-sm text-white/55">Mockup · Sr. Reactor Engineer</div>
                      <div className="text-xs px-2 py-1 rounded font-mono text-white/50" style={{ background: "rgba(255,255,255,0.07)" }}>Preview</div>
                    </div>

                    <div className="space-y-4">
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5, delay: 0.2 }}
                        className="bg-card border border-border rounded-lg p-4"
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="font-medium">Sarah Jenkins</div>
                            <div className="text-sm text-white/55">Thermal Hydraulics at NuScale</div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="icon" variant="outline" className="h-8 w-8 text-primary border-primary/30 bg-primary/10">
                              <ThumbsUp className="w-4 h-4" />
                            </Button>
                            <Button size="icon" variant="outline" className="h-8 w-8 text-muted-foreground">
                              <ArrowRight className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs font-mono text-white/55 mt-3 pt-3 border-t border-border/50">
                          +0.15 weight added to [SMR experience]
                        </p>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5, delay: 0.4 }}
                        className="bg-card border border-border rounded-lg p-4 opacity-75"
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="font-medium">Michael Chen</div>
                            <div className="text-sm text-white/55">Mechanical Engineer at Boeing</div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="icon" variant="outline" className="h-8 w-8 text-destructive border-destructive/30 bg-destructive/10">
                              <ArrowRight className="w-4 h-4 rotate-180" />
                            </Button>
                            <Button size="icon" variant="outline" className="h-8 w-8 text-muted-foreground">
                              <ArrowRight className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs font-mono text-white/55 mt-3 pt-3 border-t border-border/50">
                          -0.10 weight to [Aerospace], seeking [Nuclear]
                        </p>
                      </motion.div>
                    </div>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 40 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="order-1 lg:order-2"
              >
                <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">PIP — close the gap to your exemplary Scout.</h2>
                <p className="text-lg text-muted-foreground leading-relaxed mb-8">
                  Gilbert's <em>Potential for Improving Performance</em> = exemplary performer / typical performer.
                  Talent Scout computes it per sourcing brief: your highest-W Scout becomes the exemplar, and every
                  other Scout's PIP shows the multiplier you'd gain by copying its structure. The screen on the left
                  is a mockup of the feedback loop that produces the weight ledger.
                </p>
                <ul className="space-y-4 font-sans text-muted-foreground">
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>A / B visible, always:</strong> accomplishments produced, divided by credits and minutes spent — top of the Scorecard.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Six BEM cells, not vibes:</strong> Data, Instruments, Incentives, Knowledge, Capacity, Motives — each cell named, scored, and engineered.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <div className="bg-primary/20 p-1 rounded mt-1">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    </div>
                    <span><strong>Environment first:</strong> ~75% of performance comes from tools and feedback, not training. We fix the environment row before asking you to learn anything new.</span>
                  </li>
                </ul>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Section 6: Posture / Commitments */}
        <section className="py-24 px-6 bg-background">
          <motion.div {...reveal} className="max-w-4xl mx-auto text-center">
            <Shield className="w-12 h-12 text-primary mx-auto mb-6" />
            <h2 className="text-3xl md:text-5xl font-display font-bold mb-6">Designed for regulated verticals, extensible to every specialized req.</h2>
            <p className="text-lg text-muted-foreground leading-relaxed mb-10">
              DOE-complex employers, health systems, and other regulated hirers cannot afford black-box AI sending
              unapproved emails on their behalf. Talent Scout produces two accomplishments before any outreach ever
              leaves the platform: an audit row that reconstructs every decision, and a human click that authorizes
              every send — same gate for a Sr. Reactor Engineer brief and an EM Level II Trauma brief.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 text-left max-w-2xl mx-auto">
              <div className="p-4 border border-border rounded-lg bg-card/50">
                <div className="font-bold mb-1">Audit row · the accomplishment</div>
                <div className="text-sm text-muted-foreground">Every draft, edit, send, weight change, and feedback action is logged as a durable row you can show a client, an auditor, or a regulator.</div>
              </div>
              <div className="p-4 border border-border rounded-lg bg-card/50">
                <div className="font-bold mb-1">Human click · the gate</div>
                <div className="text-sm text-muted-foreground">No conversation opens without an explicit click from your team. No background autosends, no shadow drafts, no surprise contact.</div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Section 6c: FAQ — visible answers mirror the FAQPage JSON-LD. */}
        <section className="py-24 px-6 border-t border-border">
          <motion.div {...reveal} className="max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-3 text-center">Questions, answered.</h2>
            <p className="text-muted-foreground text-center mb-10 font-sans">
              What the platform does today — and where it's honestly still in build.
            </p>
            <Accordion type="single" collapsible className="w-full">
              {FAQ_ITEMS.map((item, i) => (
                <AccordionItem key={i} value={`faq-${i}`} className="border-border">
                  <AccordionTrigger className="text-left font-display text-lg">{item.q}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground font-sans leading-relaxed">{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </motion.div>
        </section>

        {/* Section 7: CTA */}
        <section className="py-24 px-6 border-t border-border bg-card relative overflow-hidden">
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gold/10 blur-[100px] rounded-full pointer-events-none" />

          <motion.div {...reveal} className="max-w-3xl mx-auto text-center relative z-10">
            <h2 className="text-4xl md:text-5xl font-display font-bold mb-6">Engineer your sourcing performance.</h2>
            <p className="text-xl text-muted-foreground mb-10 font-sans">
              Open the Scorecard, pick a Scout, watch the ratio move. That's the product.
            </p>
            <Link href="/sign-in">
              <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-lg px-10 h-16 rounded-full shadow-[0_0_40px_rgba(0,229,255,0.3)]">
                Open my Scorecard
              </Button>
            </Link>
          </motion.div>
        </section>
      </main>

      <footer className="bg-background border-t border-border py-12 px-6">
        <div className="max-w-7xl mx-auto flex justify-center mb-6">
          <SdvosbBadge />
        </div>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="text-muted-foreground text-sm font-sans flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            <span>An auditable AI systems product · <span className="text-foreground">Kojie family</span></span>
          </div>
          <div className="flex flex-wrap justify-center gap-6 text-sm font-mono">
            <Link href="/jobs" className="text-muted-foreground hover:text-primary transition-colors">Job Board</Link>
            <Link href="/legal" className="text-muted-foreground hover:text-primary transition-colors">Legal</Link>
            <a href="/kojie-tools/" className="text-muted-foreground hover:text-primary transition-colors">Kojie Tools</a>
            <a href="/" className="text-muted-foreground hover:text-primary transition-colors">Guardian QS</a>
            <a href="/autospec/" className="text-muted-foreground hover:text-primary transition-colors">AutoSpec</a>
            <a href="https://sovereign144.com" target="_blank" rel="noreferrer" className="text-gold hover:text-gold/80 transition-colors">Sovereign 144</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
