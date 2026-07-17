import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import { PcmCellGrid } from "@/components/branding/PcmCellGrid";
import DonateButton from "@/components/DonateButton";
import {
  Atom, Calculator, Briefcase, Cog, ArrowRight, Shield,
  Sparkles, CheckCircle2, CalendarDays, Zap, Radiation, Radio, Scale,
  ArrowUpRight, Lock, Bot, PenLine, Users, TrendingUp, Sigma, ChevronDown,
  ShieldCheck, FileKey2, Layers, GitMerge, Cpu, Globe,
} from "lucide-react";

// ─── Animation presets ────────────────────────────────────────────────────────
const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.55, ease: "easeOut" },
} as const;

function cardReveal(i: number) {
  return {
    initial: { opacity: 0, y: 30 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-80px" },
    transition: { duration: 0.55, delay: (i % 3) * 0.08, ease: "easeOut" },
  } as const;
}

// ─── Scroll cue ───────────────────────────────────────────────────────────────
function ScrollCue() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const fn = () => setVisible(window.scrollY < 120);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);
  return (
    <a
      href="#posture"
      className={`hidden md:flex fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex-col items-center gap-1 rounded-full border border-border bg-background/90 backdrop-blur-sm px-4 py-2 shadow-lg text-muted-foreground hover:text-primary hover:border-primary/50 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
    >
      <span className="text-[10px] font-mono uppercase tracking-widest">Scroll for platforms</span>
      <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none" />
    </a>
  );
}

// ─── Calendly ─────────────────────────────────────────────────────────────────
const CALENDLY_URL = "https://calendly.com/guardianposse/30min";
function CalendlyInline() {
  useEffect(() => {
    const id = "calendly-widget-script";
    if (document.getElementById(id)) return;
    const s = document.createElement("script");
    s.id = id;
    s.src = "https://assets.calendly.com/assets/external/widget.js";
    s.async = true;
    document.body.appendChild(s);
  }, []);
  return (
    <div
      className="calendly-inline-widget w-full rounded-xl overflow-hidden border border-border/50 bg-background"
      data-url={`${CALENDLY_URL}?hide_gdpr_banner=1&background_color=0b0f14&text_color=e6edf3&primary_color=00c896`}
      style={{ minWidth: "320px", height: "700px" }}
    />
  );
}

// ─── AI Governance posture pillars ────────────────────────────────────────────
type Tone = "primary" | "gold" | "violet";
const TONE: Record<Tone, { ring: string; text: string; border: string }> = {
  primary: { ring: "bg-primary/10", text: "text-primary", border: "border-primary/30" },
  gold:    { ring: "bg-yellow-400/10", text: "text-yellow-300", border: "border-yellow-400/30" },
  violet:  { ring: "bg-violet-500/10", text: "text-violet-400", border: "border-violet-400/30" },
};

type Pillar = {
  n: string;
  title: string;
  body: string;
  tone: Tone;
  icon: typeof Shield;
  tags: string[];
};

const PILLARS: Pillar[] = [
  {
    n: "01",
    title: "Every claim re-derived",
    body: "No single-model answer ever leaves the system unverified. Every AI inference is submitted to 4+ independent models across different vendors, training corpora, and hardware. Numerical gates — coefficient of variation (CV ≤ 1.0%), Modified Z-score (|Mᵢ| > 3.5), and Fleiss' κ (≥ 0.75) — must all pass before an answer is emitted.",
    tone: "primary",
    icon: GitMerge,
    tags: ["4× agent consensus", "CV · Z-score · Fleiss κ", "No silent fallback"],
  },
  {
    n: "02",
    title: "Chain of custody on every run",
    body: "Every verified output carries a sha256-chained cryptographic receipt — from sanitized prompt construction through agent votes through verified output. Tamper-evident, persisted to durable storage, surfaced as a live audit chain. The receipt is the proof, not a claim about the proof.",
    tone: "gold",
    icon: FileKey2,
    tags: ["sha256 receipt chain", "FAM-AG governance", "Audit trail"],
  },
  {
    n: "03",
    title: "Compliance-native, not compliance-bolted",
    body: "Every gate maps to a named regulatory citation: NIST AI RMF MEASURE 2.5, EU AI Act Article 9, CMMC L2, 10 CFR 73.54. The governance layer is the architecture — not a checkbox report added at the end. 504 patent-pending inventions (GP-#1–#504) cover the full governance stack from codec to cross-domain sovereignty.",
    tone: "violet",
    icon: Layers,
    tags: ["NIST AI RMF", "EU AI Act · CMMC L2", "504 patents pending"],
  },
  {
    n: "04",
    title: "Operational domain sovereignty",
    body: "The VeriGate governance root extends across four critical operational domains — Drone/UAS, Maritime, VR/Synthetic, and ISR Intelligence — unified under a single cross-domain sovereignty certificate (FAM-XD). One annual GCERT-CR aggregates all four domain compliance receipts into a single auditable artifact.",
    tone: "primary",
    icon: ShieldCheck,
    tags: ["FAM-XD cross-domain root", "Drone · Maritime · ISR · VR", "GCERT-CR annual cert"],
  },
];

// ─── Core products ────────────────────────────────────────────────────────────
type Product = {
  title: string;
  tagline: string;
  description: string;
  href: string;
  icon: typeof Atom;
  tone: Tone;
  badge?: string;
  bullets: string[];
};

const CORE_PRODUCTS: Product[] = [
  {
    title: "Guardian QS",
    tagline: "MARSSIM Final Status Survey platform",
    description:
      "Purpose-built nuclear decommissioning project management — 4-agent AI consensus, DCGL tracking, photo documentation, EVM, Monte Carlo risk, and NRC-ready FSS reports. Every calculation sealed with a cryptographic receipt.",
    href: "/dashboard",
    icon: Atom,
    tone: "primary",
    bullets: ["4-agent consensus", "Crypto-signed audit", "NRC-ready FSS"],
  },
  {
    title: "Kojie Tools",
    tagline: "263 free engineering calculators",
    description:
      "Nuclear D&D (DCGL, MARSSIM WRS, ALARA), electrical (arc flash IEEE 1584, NEC), piping (ASME B31.3), structural, HVAC, project controls (EVM), and ICS cybersecurity. No account required.",
    href: "/kojie-tools/",
    icon: Calculator,
    tone: "primary",
    badge: "Free",
    bullets: ["263 calculators", "178 standards indexed", "No sign-up"],
  },
  {
    title: "AutoSpec",
    tagline: "Automation engineering calculators",
    description:
      "SIL/PFD, LOPA, hazardous area classification, PSM/RMP, VFD sizing, alarm rationalization (ISA-18.2), robot safety distance, and PID tuning — for process and discrete automation engineers.",
    href: "/autospec/",
    icon: Cog,
    tone: "gold",
    badge: "Free",
    bullets: ["ISA-61511 SIL", "IEC 62443", "NEC 505 / IEC 60079"],
  },
  {
    title: "Verified Legal AI",
    tagline: "Chain of custody for legal reasoning",
    description:
      "Every citation independently re-derived. A multi-agent verification gate catches hallucinated cites, flags overruled law, and red-teams the reasoning — the same receipt-chained discipline applied to legal work.",
    href: "/verified-legal-ai/",
    icon: Scale,
    tone: "violet",
    badge: "New",
    bullets: ["Citation verification", "Good-law check", "Provenance & confidence"],
  },
  {
    title: "GP Nuclear Cybersecurity",
    tagline: "Plant digital asset protection",
    description:
      "Nuclear-sector cybersecurity for operators, EPCs, and DOE contractors — critical-digital-asset inventories, supply-chain assurance, and program documentation aligned to 10 CFR 73.54, NEI 08-09, and NRC RG 5.71.",
    href: "https://gpcybersecurity.com",
    icon: Radiation,
    tone: "gold",
    badge: "Sibling",
    bullets: ["10 CFR 73.54", "NEI 08-09", "NRC RG 5.71"],
  },
  {
    title: "Guardian Posse VeriGate",
    tagline: "Nucleus Codec · 504 patents · Operational domain governance",
    description:
      "Nucleus Codec governance layer — 504 patent-pending inventions spanning AI governance, full chain audit, and four operational domains: Drone/UAS, Maritime, VR/Synthetic, and ISR Intelligence. Cross-domain sovereignty root (FAM-XD) aggregates all four. PCM-I–XII live codec with GCQ compaction.",
    href: "/atombeam-grid/",
    icon: Radio,
    tone: "primary",
    badge: "Sibling",
    bullets: ["504 patents pending", "4-domain sovereignty", "PCM-I–XII + VeriGate"],
  },
];

// ─── GP Platforms ─────────────────────────────────────────────────────────────
const GP_PLATFORMS: Product[] = [
  {
    title: "GPWriter",
    tagline: "AI writing assistant",
    description:
      "AI writing assistant for drafting, editing, and refining copy — from long-form documents to short marketing and outreach text. Built on the same verified-AI backbone.",
    href: "https://gpwriter.com",
    icon: PenLine,
    tone: "violet",
    badge: "Platform",
    bullets: ["Drafting & editing", "Tone control", "Long-form support"],
  },
  {
    title: "AuthentiAAD",
    tagline: "Identity & access assurance",
    description:
      "Identity and access management with a governance-first posture — authentication, authorization, and audit trails built for regulated-industry compliance requirements.",
    href: "https://authentiaad.com",
    icon: Lock,
    tone: "primary",
    badge: "Platform",
    bullets: ["Identity governance", "Access assurance", "Audit-native"],
  },
  {
    title: "Kojie Talent Scout",
    tagline: "AI sourcing for engineering recruiting",
    description:
      "Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus a feedback-driven AI scout for nuclear, engineering, and ICS-cybersecurity hiring.",
    href: "/talent-scout/",
    icon: Briefcase,
    tone: "primary",
    badge: "Platform",
    bullets: ["5 board APIs", "Apollo + Hunter", "AI scout agents"],
  },
  {
    title: "Discover New Leads",
    tagline: "CRM & lead generation",
    description:
      "CRM and lead-generation for finding, organizing, and tracking prospects through the sales pipeline. A Guardian Posse™ platform product.",
    href: "https://discovernewleads.com",
    icon: Users,
    tone: "gold",
    badge: "Platform",
    bullets: ["Lead sourcing", "Pipeline tracking", "Contact management"],
  },
  {
    title: "Velocity Capital Growth",
    tagline: "Stock & crypto trading tools",
    description:
      "Trading tools for stocks and crypto — market tracking and trade workflows for active investors.",
    href: "https://velocitycapitalgrowth.com",
    icon: TrendingUp,
    tone: "gold",
    badge: "Platform",
    bullets: ["Stocks & crypto", "Market tracking", "Trade workflows"],
  },
  {
    title: "sovereign144",
    tagline: "The verification math engine",
    description:
      "The math layer behind every Guardian Posse™ verified-AI product. CV · Modified Z · Fleiss κ · sha256-chained receipts — the Truth Algorithm that produces each run's verification hash.",
    href: "https://sovereign144.com",
    icon: Sigma,
    tone: "violet",
    badge: "Engine",
    bullets: ["CV · Z-score · Fleiss κ", "sha256-chained receipts", "Multi-agent consensus"],
  },
];

// ─── Product card ─────────────────────────────────────────────────────────────
function ProductCard({ p, i }: { p: Product; i: number }) {
  const t = TONE[p.tone];
  const Icon = p.icon;
  return (
    <motion.a
      {...cardReveal(i)}
      href={p.href}
      className="glass-panel group relative rounded-xl border border-border p-7 flex flex-col transition-shadow hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)] hover:-translate-y-0.5"
      data-testid={`hub-product-${p.title.toLowerCase().replace(/\s+/g, "-")}`}
    >
      {p.badge && (
        <span className="absolute top-4 right-4 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-foreground/5 border border-border">
          {p.badge}
        </span>
      )}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className={`rounded-2xl ${t.ring} ${t.text} p-3`}>
          <Icon className="h-7 w-7" />
        </div>
        <span className="font-display text-4xl font-bold text-muted-foreground/20 leading-none">
          {String(i + 1).padStart(2, "0")}
        </span>
      </div>
      <h3 className={`text-xl font-display font-bold text-foreground mb-1`}>{p.title}</h3>
      <p className={`text-sm font-medium ${t.text} mb-3`}>{p.tagline}</p>
      <p className="text-sm text-muted-foreground leading-relaxed flex-1">{p.description}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {p.bullets.map((b) => (
          <li key={b} className="text-xs px-2 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/50">
            {b}
          </li>
        ))}
      </ul>
      <div className={`mt-5 inline-flex items-center gap-1.5 text-sm font-medium ${t.text} group-hover:opacity-80 transition-opacity`}>
        Open
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </motion.a>
  );
}

// ─── Governance pillar card ───────────────────────────────────────────────────
function PillarCard({ p, i }: { p: Pillar; i: number }) {
  const t = TONE[p.tone];
  const Icon = p.icon;
  return (
    <motion.div
      {...cardReveal(i)}
      className="glass-panel rounded-xl border border-border p-7 flex flex-col hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)] transition-shadow"
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className={`rounded-2xl ${t.ring} ${t.text} p-3`}>
          <Icon className="h-7 w-7" />
        </div>
        <span className="font-display text-5xl font-bold text-muted-foreground/20 leading-none">
          {p.n}
        </span>
      </div>
      <h3 className="text-xl font-display font-bold text-foreground mb-3">{p.title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed flex-1">{p.body}</p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {p.tags.map((tag) => (
          <li key={tag} className={`text-xs px-2 py-1 rounded-md border ${t.border} ${t.text} bg-foreground/5`}>
            {tag}
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

// ─── Hub page ─────────────────────────────────────────────────────────────────
export default function Hub() {
  useEffect(() => {
    document.title = "Guardian Posse™ — Critical Infrastructure AI Governance";
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-background/95 text-foreground">
      <SiteMeta
        title="Guardian Posse™ — Critical Infrastructure AI Governance"
        description="Guardian Posse, LLC — every AI inference sealed by a cryptographic receipt chain, every cybersecurity posture independently verified, every compliance claim independently re-derived. 504 patent-pending inventions, CMMC L2, NIST AI RMF, EU AI Act."
        canonical="https://kojie.works/"
      />
      <ScrollCue />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/50">
        <PcmCellGrid />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-28 text-center">
          <motion.div {...reveal}>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Critical Infrastructure · AI Governance · Cybersecurity
            </div>
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              className="mx-auto mb-6 h-28 w-28 sm:h-36 sm:w-36 object-contain drop-shadow-[0_0_32px_rgba(56,189,248,0.30)]"
            />
            <h1 className="text-4xl sm:text-6xl font-display font-bold tracking-tight text-foreground">
              Guardian Posse<span className="text-primary">™</span>
            </h1>
            <p className="mt-3 text-sm sm:text-base font-semibold text-foreground/80 tracking-wide font-mono uppercase">
              Critical Infrastructure AI Governance
            </p>
            <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
              Every AI inference sealed by a cryptographic receipt chain. Every
              cybersecurity posture independently verified. Every compliance claim
              independently re-derived — not reported, not approximated.{" "}
              <span className="text-foreground font-medium">Guardian Posse, LLC.</span>
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {[
                "FAM-AG receipt chain",
                "CMMC · NIST AI RMF · EU AI Act",
                "504 patents pending",
                "263 free engineering calculators",
              ].map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  {s}
                </span>
              ))}
            </div>

            {/* ── PCM^RTOS mission strip ── */}
            <div className="mt-10 mx-auto max-w-3xl rounded-2xl border border-cyan-500/20 bg-cyan-500/5 px-6 py-5 text-left space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-400 border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 rounded-full">
                  PCM<sup>RTOS</sup>
                </span>
                <span className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">
                  Video Telemetry at RTOS Speeds · 110 formal-property proofs
                </span>
              </div>
              <p className="text-sm text-foreground/85 leading-relaxed">
                Think of a fighter jet, a nuclear plant, or a self-driving car — machines making thousands of
                decisions per second, too fast for a human to review.{" "}
                <strong className="text-foreground">Guardian Posse</strong> built{" "}
                <span className="text-cyan-400 font-semibold">PCM^RTOS</span>: a tiny wrapper that rides
                inside those real-time operating systems and stamps a cryptographic receipt on{" "}
                <em>every</em> AI decision before it leaves the chip. Now every video telemetry frame
                is sealed into a tamper-evident chain at hardware speed — with no latency penalty.
                That is what nobody else has ever shipped.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/atombeam-grid/neurpac-testbed"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  PCM Integration Testbed — 110 live proofs
                  <ArrowUpRight className="w-3 h-3" />
                </a>
                <a
                  href="/atombeam-grid/"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  NeurPac / VeriGate platform
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* ── CTAs ── */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#posture"
                className="inline-flex items-center gap-2 rounded-lg border border-primary bg-primary/10 px-6 py-3 text-sm font-semibold text-primary hover:bg-primary/20 transition-all"
              >
                <Zap className="w-4 h-4" />
                Explore the Platform
              </a>
              <a
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/10 px-6 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all"
              >
                Guardian QS Dashboard
                <ArrowRight className="w-4 h-4" />
              </a>
              <DonateButton />
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── AI Governance posture ── */}
      <section id="posture" className="mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="mb-12">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
            Governance posture · How we think
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold">
            AI governance is architecture,{" "}
            <span className="text-primary italic">not a checkbox</span>
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            Guardian Posse builds the verification and governance layer first —
            then builds the product on top of it. Four non-negotiable postures
            apply to every product in the ecosystem.
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 gap-7">
          {PILLARS.map((p, i) => <PillarCard key={p.n} p={p} i={i} />)}
        </div>
      </section>

      {/* ── PCMrtos feature ── */}
      <section className="border-t border-border/50 bg-background/60">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <motion.div {...reveal}>
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-rose-500/30 bg-rose-500/5 text-rose-300 text-xs font-mono mb-8">
              <Zap className="h-3.5 w-3.5" />
              PCM<sup className="text-[9px] font-bold text-rose-400">rtos</sup>
              &nbsp;· Guardian Posse · GP-#89–#125 (preparing/submitted)
            </div>

            {/* Headline */}
            <h2 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold leading-[1.05] mb-8">
              PCM<sup className="text-2xl sm:text-3xl font-bold text-rose-400 align-super">rtos</sup>
              <br />
              <span className="text-rose-400">Hardware-Rooted</span>{" "}
              <span className="text-foreground">Compliance</span>
              <br />
              <span className="text-foreground">at </span>
              <span className="text-emerald-400">RTOS Speed</span>
            </h2>

            {/* Body */}
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-3xl mb-8">
              Guardian Posse's PCM-hardware-native codec and compliance layer.
              Twenty-eight interlocking innovations (GP-#89–#116, preparing) in seven
              families —{" "}
              <span className="text-foreground/80">FAM-S Codec Core</span>,{" "}
              <span className="text-foreground/80">FAM-T CRTA Chains</span>,{" "}
              <span className="text-foreground/80">FAM-U VeriGate</span>,{" "}
              <span className="text-foreground/80">FAM-V Production Bridge</span>,{" "}
              <span className="text-foreground/80">FAM-W Lifecycle & Compliance</span>,{" "}
              <span className="text-foreground/80">FAM-X Power-Adaptive Encoding</span>,{" "}
              <span className="text-foreground/80">FAM-Y Production SDK Integrity</span>{" "}
              — rooted in PCM multi-level cell physics: wear counters, MLC resistance
              states, and read-disturb thresholds are physical facts, not software
              assertions.
            </p>

            {/* Tags */}
            <div className="flex flex-wrap gap-3">
              {[
                { label: "28 innovations",         color: "border-emerald-400/30 text-emerald-300 bg-emerald-400/5" },
                { label: "7 families (S/T/U/V/W/X/Y)", color: "border-rose-400/30 text-rose-300 bg-rose-400/5" },
                { label: "GP-#89–#116",            color: "border-rose-400/30 text-rose-300 bg-rose-400/5" },
                { label: "IEC 61508 · DO-178C · IEC 62443", color: "border-sky-400/30 text-sky-300 bg-sky-400/5" },
              ].map(({ label, color }) => (
                <span key={label} className={`text-xs font-mono px-3 py-1.5 rounded-full border ${color}`}>
                  {label}
                </span>
              ))}
            </div>

            {/* CTA */}
            <div className="mt-8">
              <a
                href="/atombeam-grid/"
                className="inline-flex items-center gap-2 text-sm font-medium text-rose-400 hover:opacity-80 transition-opacity group"
              >
                Explore the PCM<sup className="text-[9px] font-bold align-super">rtos</sup> codec →
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Core products ── */}
      <section id="products" className="border-t border-border/50 mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="mb-12">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
            Core products · AI governance infrastructure
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold">
            Purpose-built for critical infrastructure
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            Nuclear decommissioning, engineering compliance, legal AI, and domain sovereignty —
            every product runs the same receipt-chained verification discipline.
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-7">
          {CORE_PRODUCTS.map((p, i) => <ProductCard key={p.title} p={p} i={i} />)}
        </div>
      </section>

      {/* ── GP Platforms ── */}
      <section className="border-t border-border/50 mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="mb-12">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-yellow-300 mb-3">
            Guardian Posse platforms · Sibling products
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold">
            The broader GP network
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            Writing, identity, recruiting, growth, and the math engine — all built
            and owned by Guardian Posse, LLC under one verification standard.
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-7">
          {GP_PLATFORMS.map((p, i) => <ProductCard key={p.title} p={p} i={i} />)}
        </div>
      </section>

      {/* ── Book a call — branded ── */}
      <section id="book" className="border-t border-border/50 relative overflow-hidden">
        {/* Branded background gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_center,_var(--tw-gradient-stops))] from-primary/8 via-background to-background pointer-events-none" />

        <div className="relative mx-auto max-w-6xl px-6 py-20">
          <motion.div {...reveal}>
            {/* GP identity block */}
            <div className="flex flex-col items-center text-center mb-12">
              <img
                src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                alt="Guardian Posse"
                className="h-20 w-20 object-contain mb-5 drop-shadow-[0_0_20px_rgba(56,189,248,0.30)]"
              />

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-5">
                <CalendarDays className="h-3.5 w-3.5" />
                30-minute intro call · no pitch deck required
              </div>

              <h2 className="text-3xl sm:text-5xl font-display font-bold text-foreground mb-4">
                Book time with <span className="text-primary">Kojie</span>
              </h2>
              <p className="text-muted-foreground max-w-xl leading-relaxed mb-6">
                Critical infrastructure, AI governance, CMMC compliance, or just a
                question — bring it. Thirty minutes, direct conversation.
              </p>

              {/* Trust badges */}
              <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
                {[
                  { icon: ShieldCheck, label: "SDVOSB verified" },
                  { icon: Lock,        label: "Verified AI systems" },
                  { icon: Zap,         label: "504 patents pending" },
                ].map(({ icon: Icon, label }) => (
                  <span key={label} className="inline-flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-full border border-border bg-foreground/5 text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Calendly widget in a branded frame */}
            <div className="rounded-2xl border border-primary/20 shadow-[0_0_60px_-20px_rgba(56,189,248,0.15)] overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-3 bg-primary/5 border-b border-primary/20">
                <img
                  src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                  alt=""
                  className="h-6 w-6 object-contain opacity-80"
                />
                <span className="text-xs font-mono uppercase tracking-widest text-primary">
                  Guardian Posse™ · Schedule a call
                </span>
              </div>
              <CalendlyInline />
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
}
