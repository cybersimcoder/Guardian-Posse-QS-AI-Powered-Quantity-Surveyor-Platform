import { useState, useEffect } from "react";
import { motion, useReducedMotion, useAnimationControls, type Variants } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase } from "@/lib/api";
import {
  Building2, HardDrive, ShieldCheck, Star, Layers, Sparkles,
  CheckCircle2, ArrowLeft, Scale, CalendarDays, ChevronRight,
  Loader2, ExternalLink, AlertTriangle, X, Lock, Cpu, Globe,
  Zap, FileText, BarChart3, Radio, ArrowRight, Package,
} from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};
const stagger: Variants = {
  hidden: {},
  show:   { transition: { staggerChildren: 0.08 } },
};
const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show:   { opacity: 1, transition: { duration: 0.6 } },
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/* ── Animated floating orb ── */
function Orb({ cx, cy, r, color, delay }: { cx: number; cy: number; r: number; color: string; delay: number }) {
  return (
    <motion.g
      animate={{ y: [0, -18, 10, 0], opacity: [0.6, 1, 0.7, 0.6], scale: [1, 1.12, 0.92, 1] }}
      transition={{ duration: 6 + delay, repeat: Infinity, ease: "easeInOut", delay }}
      style={{ originX: cx, originY: cy }}
    >
      <circle cx={cx} cy={cy} r={r} fill={color} />
    </motion.g>
  );
}

/* ── Animated shield icon ── */
function AnimatedShield() {
  return (
    <div className="relative w-20 h-20 mx-auto mb-6">
      {/* outer pulse ring */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(167,139,250,0.25) 0%, transparent 70%)" }}
        animate={{ scale: [1, 1.35, 1], opacity: [0.7, 0, 0.7] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* second ring */}
      <motion.div
        className="absolute inset-2 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(167,139,250,0.18) 0%, transparent 70%)" }}
        animate={{ scale: [1, 1.25, 1], opacity: [0.5, 0, 0.5] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
      />
      {/* icon core */}
      <motion.div
        className="absolute inset-3 rounded-xl border border-violet-500/40 bg-violet-500/10 flex items-center justify-center"
        animate={{ borderColor: ["rgba(139,92,246,0.4)", "rgba(139,92,246,0.8)", "rgba(139,92,246,0.4)"] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
      >
        <ShieldCheck className="w-6 h-6 text-violet-400" />
      </motion.div>
    </div>
  );
}

/* ── Ticker: scrolling brand names ── */
const BRAND_NAMES = [
  "Brown Federal Services",
  "Your Company Name",
  "Nuclear Compliance Platform",
  "Federal AI Systems",
  "Your Brand Here",
];
function BrandTicker() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx(i => (i + 1) % BRAND_NAMES.length), 2200);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-violet-500/20 bg-violet-500/6 px-4 py-2 text-sm font-mono text-violet-300 overflow-hidden mb-8">
      <Globe className="w-3.5 h-3.5 shrink-0 text-violet-400" />
      <span className="text-violet-500/60 text-xs">YOUR BRAND:</span>
      <div className="relative h-5 w-52 overflow-hidden">
        {BRAND_NAMES.map((name, i) => (
          <motion.span
            key={name}
            className="absolute inset-0 flex items-center"
            initial={{ y: 20, opacity: 0 }}
            animate={i === idx ? { y: 0, opacity: 1 } : { y: -20, opacity: 0 }}
            transition={{ duration: 0.38, ease: EASE }}
          >
            {name}
          </motion.span>
        ))}
      </div>
    </div>
  );
}

/* ── Products they receive ── */
const PRODUCTS = [
  {
    color: "cyan",
    icon: Cpu,
    name: "SpiderClaw™ Offline Agent",
    label: "FAM-SW · Local AI Enforcement",
    tagline: "Your brand. Their premises. Zero cloud.",
    bullets: [
      "Raspberry Pi 5 — $120 hardware, no per-seat SaaS",
      "Ollama + llama3.1:8b offline inference",
      "SCSL → SCGN → SCAW → SCWV four-phase boot chain",
      "ECDSA P-256 customer-held keys",
      "CMMC L2 110-practice receipt mapping",
    ],
    accent: "border-cyan-500/30 bg-cyan-500/5",
    badge: "border-cyan-500/30 bg-cyan-500/8 text-cyan-400",
    iconBg: "bg-cyan-500/10 border-cyan-500/20",
    iconColor: "text-cyan-400",
    barColor: "bg-cyan-400",
  },
  {
    color: "violet",
    icon: ShieldCheck,
    name: "AIGoverner™ RTOS SDK",
    label: "PCM^RTOS · Gov^rnd Certified",
    tagline: "Every AI action receipted at interrupt priority.",
    bullets: [
      "Real-time governance receipts per inference call",
      "ML-DSA-65 post-quantum signing (CRYSTALS-Dilithium)",
      "HMAC-SHA384 CNSA 2.0 audit chain",
      "VPS³ Verify-Proof-Seal enforcement pipeline",
      "Sub-millisecond decision loop — no GC in hot path",
    ],
    accent: "border-violet-500/30 bg-violet-500/5",
    badge: "border-violet-500/30 bg-violet-500/8 text-violet-400",
    iconBg: "bg-violet-500/10 border-violet-500/20",
    iconColor: "text-violet-400",
    barColor: "bg-violet-400",
  },
  {
    color: "emerald",
    icon: BarChart3,
    name: "Guardian QS",
    label: "MARSSIM · NRC · Nuclear D&D",
    tagline: "The nuclear decommissioning platform — under your logo.",
    bullets: [
      "MARSSIM Class 1/2/3 auto-classification",
      "DCGL tracking, WRS & Sign Test at α=0.05",
      "ALARA dose management, NRC-ready FSS reports",
      "10 CFR 20.1402 / NUREG-1757 compliant exports",
      "Crypto-signed audit trail from survey to submission",
    ],
    accent: "border-emerald-500/30 bg-emerald-500/5",
    badge: "border-emerald-500/30 bg-emerald-500/8 text-emerald-400",
    iconBg: "bg-emerald-500/10 border-emerald-500/20",
    iconColor: "text-emerald-400",
    barColor: "bg-emerald-400",
  },
  {
    color: "amber",
    icon: FileText,
    name: "VeriGate Evidence Archive",
    label: "CRTA Chain · Offline-Verifiable",
    tagline: "Your clients' evidence archive — sealed, named, and branded.",
    bullets: [
      "Tamper-evident CRTA receipt chain per audit event",
      "Custom archive name (e.g. 'Brown Federal Evidence Vault')",
      "NRC 73.54 + CMMC L1+L2 unified bundle",
      "Offline-verifiable — no GP infrastructure required at audit",
      "SHA-384 chain with hash-agile auto-detection",
    ],
    accent: "border-amber-500/30 bg-amber-500/5",
    badge: "border-amber-500/30 bg-amber-500/8 text-amber-400",
    iconBg: "bg-amber-500/10 border-amber-500/20",
    iconColor: "text-amber-400",
    barColor: "bg-amber-400",
  },
  {
    color: "sky",
    icon: Radio,
    name: "Nucleus Codec Compression",
    label: "FAM-NCCS · >90% Bandwidth Reduction",
    tagline: "More data over constrained nuclear site links.",
    bullets: [
      ">90% lossless telemetry compression",
      "Ideal for air-gapped and classified-site networks",
      "Encoder/decoder pair — field server stays on-prem",
      "Chain-sealed codec receipts per transmission epoch",
      "SBOM-backed build provenance on every codec version",
    ],
    accent: "border-sky-500/30 bg-sky-500/5",
    badge: "border-sky-500/30 bg-sky-500/8 text-sky-400",
    iconBg: "bg-sky-500/10 border-sky-500/20",
    iconColor: "text-sky-400",
    barColor: "bg-sky-400",
  },
  {
    color: "rose",
    icon: Zap,
    name: "Whitelabel Branding Layer",
    label: "Custom Domain · Your Identity",
    tagline: "Guardian Posse powers it. Your brand owns the room.",
    bullets: [
      "Custom domain (compliance.yourcompany.com)",
      "Logo, colors, and evidence archive naming — all yours",
      "No Guardian Posse branding visible to end clients",
      "Signed White-Label Partner Agreement within 2 days",
      "600-patent IP moat backs every client deployment",
    ],
    accent: "border-rose-500/30 bg-rose-500/5",
    badge: "border-rose-500/30 bg-rose-500/8 text-rose-400",
    iconBg: "bg-rose-500/10 border-rose-500/20",
    iconColor: "text-rose-400",
    barColor: "bg-rose-400",
  },
];

const FEATURES = [
  { Icon: Building2,   title: "Your brand, your domain",       body: "Brown Federal Services Compliance Platform — powered silently by Guardian Posse. Your logo, your domain, your evidence archive name." },
  { Icon: HardDrive,   title: "Offline-first by default",      body: "Nuclear facilities are air-gapped. The white-label stack runs entirely on-site — no cloud dependency, no data egress, no exceptions." },
  { Icon: ShieldCheck, title: "NRC + CMMC unified evidence",    body: "One tamper-evident archive covers NRC 73.54 and CMMC L1. Auditors from either regulator get the same sealed bundle." },
  { Icon: Star,        title: "600-invention IP moat",         body: "600 filed patent-pending inventions behind the receipt chain. Your clients get that protection without building or maintaining it." },
  { Icon: Layers,      title: "Nucleus >90% compression",      body: "Telemetry compressed >90% before it moves — ideal for bandwidth-limited nuclear facility networks and classified-site constraints." },
  { Icon: Sparkles,    title: "SpiderClaw Phase 6 lab ready",  body: "Every graduate is ready to deploy the white-label stack on day one. No ramp-up time for your technical team." },
];

type Tier = "pilot" | "professional";

interface PricingTier {
  id: Tier | "enterprise";
  name: string;
  badge: string;
  price: string;
  priceNote: string;
  color: string;
  borderColor: string;
  bgColor: string;
  highlight: boolean;
  items: string[];
  cta: string;
}

const TIERS: PricingTier[] = [
  {
    id: "pilot",
    name: "Pilot Partner",
    badge: "Start here",
    price: "Contact BFS",
    priceNote: "pricing confirmed soon · 6-month license",
    color: "text-cyan-400",
    borderColor: "border-cyan-500/30",
    bgColor: "bg-cyan-500/5",
    highlight: false,
    items: [
      "Up to 3 nuclear facility sites",
      "SpiderClaw offline agent",
      "AIGoverner™ RTOS SDK",
      "NRC 73.54 + CMMC L1 evidence chain",
      "White-label branding overlay",
      "Custom evidence archive naming",
      "SpiderClaw Phase 6 lab ready",
      "Email onboarding support",
    ],
    cta: "Start Pilot Partnership",
  },
  {
    id: "professional",
    name: "Professional Partner",
    badge: "Most popular",
    price: "Contact BFS",
    priceNote: "pricing confirmed soon · 12-month license",
    color: "text-violet-400",
    borderColor: "border-violet-500/40",
    bgColor: "bg-violet-500/8",
    highlight: true,
    items: [
      "Up to 15 nuclear facility sites",
      "SpiderClaw offline agent (all sites)",
      "AIGoverner™ RTOS SDK",
      "NRC 73.54 + CMMC L1+L2 evidence chain",
      "Full white-label branding overlay",
      "Custom domain + evidence archive name",
      "Priority onboarding + deployment support",
      "OTComply SDK Bridge (FAM-OB)",
      "Nucleus codec compression included",
    ],
    cta: "Start Professional Partnership",
  },
  {
    id: "enterprise",
    name: "Enterprise Partner",
    badge: "Custom",
    price: "Contact",
    priceNote: "tailored to deployment scope",
    color: "text-amber-400",
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/5",
    highlight: false,
    items: [
      "Unlimited facility deployments",
      "Dedicated white-label environment",
      "Full custom branding throughout",
      "CMMC L1+L2 + NRC 73.54 + IEC 62443",
      "SLA + dedicated account team",
      "Custom receipt chain configurations",
      "On-site deployment engineering support",
      "Executive briefing + quarterly reviews",
    ],
    cta: "Book a Discovery Call",
  },
];

function CheckoutForm({ tier, onClose }: { tier: Tier; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tierObj = TIERS.find(t => t.id === tier)!;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/stripe/whitelabel-checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, tier }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error ?? "Checkout failed");
      window.location.href = data.url;
    } catch (err: any) {
      setError(err.message ?? "Failed to start checkout");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 340, damping: 28 } }}
        className="relative w-full max-w-md bg-background border border-border rounded-2xl shadow-2xl p-6"
        onClick={e => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 w-7 h-7 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground">
          <X className="w-3.5 h-3.5" />
        </button>
        <div className={`text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border mb-3 inline-block ${tierObj.borderColor} ${tierObj.bgColor} ${tierObj.color}`}>
          {tierObj.name}
        </div>
        <h2 className="text-lg font-display font-bold mb-1">{tierObj.price}</h2>
        <p className="text-xs text-muted-foreground mb-5">{tierObj.priceNote} — initiates the partner agreement process. You will receive a signed partnership agreement after checkout.</p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="email"
            required
            placeholder="your@email.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          {error && (
            <p className="flex items-center gap-1.5 text-xs text-red-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading || !email}
            className="flex items-center justify-center gap-2 w-full rounded-lg bg-primary/20 border border-primary/40 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {loading ? "Redirecting to Stripe…" : "Continue to Stripe"}
          </button>
          <p className="text-[10px] text-center text-muted-foreground/60">
            Secured by Stripe. Your card information never touches our servers.{" "}
            <a href="/legal?tab=payments" className="underline hover:text-muted-foreground transition-colors">Refund policy</a>
          </p>
        </form>
      </motion.div>
    </div>
  );
}

export default function WhitelabelProgram() {
  const reduce = useReducedMotion();

  const rv = {
    initial: reduce ? undefined : "hidden",
    whileInView: reduce ? undefined : "show",
    viewport: { once: true, margin: "-60px" },
  } as const;

  const [activeTier, setActiveTier] = useState<Tier | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="White-Label Partner Program — Guardian Posse™"
        description="Deploy the Guardian Posse / SpiderClaw compliance stack under your own brand. Nuclear-grade AI governance for your clients — your logo, your domain, your evidence archive."
        canonical="https://kojie.works/whitelabel-program"
      />

      {/* ── Nav bar ── */}
      <div className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-6 h-14 flex items-center gap-4">
          <a href={`${BASE}/partners/brown-ai`} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Brown Federal Services
          </a>
          <span className="text-border">·</span>
          <span className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">White-Label Program</span>
        </div>
      </div>

      {/* ══════════════ HERO ══════════════ */}
      <section className="relative overflow-hidden border-b border-violet-500/20 bg-[#07050f] py-24 px-6">

        {/* Animated SVG orb field */}
        {!reduce && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
            <defs>
              <radialGradient id="orb-v" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(139,92,246,0.35)" />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
              <radialGradient id="orb-c" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(6,182,212,0.25)" />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
            </defs>
            <Orb cx={120} cy={180} r={90} color="url(#orb-v)" delay={0} />
            <Orb cx={900} cy={100} r={70} color="url(#orb-c)" delay={1.2} />
            <Orb cx={600} cy={280} r={55} color="url(#orb-v)" delay={2.1} />
            <Orb cx={200} cy={320} r={40} color="url(#orb-c)" delay={0.7} />
            <Orb cx={1100} cy={240} r={60} color="url(#orb-v)" delay={1.8} />
          </svg>
        )}

        {/* Fine grid */}
        <div aria-hidden className="absolute inset-0 opacity-[0.035]" style={{ backgroundImage: "linear-gradient(to right,currentColor 1px,transparent 1px),linear-gradient(to bottom,currentColor 1px,transparent 1px)", backgroundSize: "36px 36px", color: "#a78bfa", maskImage: "radial-gradient(ellipse at top center, black 30%, transparent 75%)", WebkitMaskImage: "radial-gradient(ellipse at top center, black 30%, transparent 75%)" }} />

        {/* Glowing bottom border */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />

        <motion.div
          {...rv}
          variants={stagger}
          className="relative mx-auto max-w-3xl text-center"
        >
          {/* Animated badge */}
          <motion.div variants={fadeUp} className="flex justify-center mb-4">
            <motion.div
              className="inline-flex items-center gap-2 rounded-full border border-violet-500/35 bg-violet-500/10 px-4 py-1.5 text-xs font-mono uppercase tracking-widest text-violet-300"
              animate={{ boxShadow: ["0 0 0px rgba(139,92,246,0)", "0 0 18px rgba(139,92,246,0.4)", "0 0 0px rgba(139,92,246,0)"] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <motion.span
                className="w-1.5 h-1.5 rounded-full bg-violet-400"
                animate={{ opacity: [1, 0.2, 1] }}
                transition={{ duration: 1.4, repeat: Infinity }}
              />
              White-Label Partner Program
            </motion.div>
          </motion.div>

          {/* Animated shield */}
          <motion.div variants={fadeIn}>
            <AnimatedShield />
          </motion.div>

          {/* Headline */}
          <motion.h1 variants={fadeUp} className="font-display text-4xl sm:text-6xl font-bold tracking-tight mb-4 leading-[1.05]">
            Deploy Guardian Posse™{" "}
            <span className="text-violet-400">Under Your Brand</span>
          </motion.h1>

          {/* Sub */}
          <motion.p variants={fadeUp} className="text-lg text-muted-foreground leading-relaxed mb-6 max-w-2xl mx-auto">
            The full SpiderClaw + AIGoverner™ RTOS compliance stack — white-labeled for nuclear operators,
            federal integrators, and defense contractors. Your logo, your domain, your evidence archive.
            <span className="text-foreground font-medium"> Guardian Posse powers it silently.</span>
          </motion.p>

          {/* Animated brand ticker */}
          <motion.div variants={fadeUp} className="flex justify-center">
            <BrandTicker />
          </motion.div>

          {/* Trust chips */}
          <motion.div variants={fadeUp} className="flex flex-wrap gap-2.5 justify-center">
            {[
              { label: "600+ filed inventions", color: "border-violet-500/30 text-violet-300 bg-violet-500/8" },
              { label: "NRC 73.54 + CMMC L1+L2", color: "border-emerald-500/30 text-emerald-300 bg-emerald-500/8" },
              { label: "Air-gap capable", color: "border-cyan-500/30 text-cyan-300 bg-cyan-500/8" },
              { label: "No GP branding visible to end clients", color: "border-amber-500/30 text-amber-300 bg-amber-500/8" },
              { label: "Offline-verifiable receipts", color: "border-sky-500/30 text-sky-300 bg-sky-500/8" },
            ].map(c => (
              <motion.span
                key={c.label}
                whileHover={{ scale: 1.04, y: -1 }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${c.color}`}
              >
                <CheckCircle2 className="w-3 h-3 shrink-0" /> {c.label}
              </motion.span>
            ))}
          </motion.div>

          {/* Hero CTA */}
          <motion.div variants={fadeUp} className="flex flex-wrap gap-3 justify-center mt-8">
            <motion.button
              onClick={() => setActiveTier("professional")}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-sm font-bold text-white hover:bg-violet-500 transition-colors shadow-[0_4px_24px_-4px_rgba(139,92,246,0.6)]"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              <Package className="w-4 h-4" /> Start Professional Partnership
            </motion.button>
            <motion.button
              onClick={() => setActiveTier("pilot")}
              className="inline-flex items-center gap-2 rounded-lg border border-violet-500/35 bg-violet-500/8 px-6 py-3 text-sm font-semibold text-violet-300 hover:bg-violet-500/15 transition-colors"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              Contact BFS — Start Pilot <ArrowRight className="w-4 h-4" />
            </motion.button>
          </motion.div>
        </motion.div>
      </section>

      {/* ══════════════ PRODUCT SUITE LAYOUT ══════════════ */}
      <section className="py-20 px-6 border-b border-border/50 bg-gradient-to-b from-background to-card/30">
        <div className="mx-auto max-w-6xl">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="text-center mb-12">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2">What your clients receive</div>
              <h2 className="font-display text-3xl font-bold mb-3">A complete compliance stack — branded as yours</h2>
              <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
                Six production-ready products ship under your brand on day one. No build time.
                No maintenance overhead. 600 inventions of IP moat protecting every client engagement.
              </p>
            </motion.div>

            {/* 3-column product grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {PRODUCTS.map((p, i) => {
                const Icon = p.icon;
                return (
                  <motion.div
                    key={p.name}
                    variants={fadeUp}
                    whileHover={{ y: -4, transition: { duration: 0.2 } }}
                    className={`rounded-2xl border p-6 flex flex-col gap-4 cursor-default ${p.accent}`}
                  >
                    {/* Header */}
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${p.iconBg}`}>
                        <Icon className={`w-5 h-5 ${p.iconColor}`} />
                      </div>
                      <div>
                        <div className={`text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border mb-1 inline-block ${p.badge}`}>
                          {p.label}
                        </div>
                        <div className="font-display font-bold text-sm leading-tight">{p.name}</div>
                      </div>
                    </div>

                    {/* Tagline */}
                    <p className={`text-xs font-medium ${p.iconColor} leading-snug`}>{p.tagline}</p>

                    {/* Bullet list */}
                    <ul className="flex flex-col gap-1.5 flex-1">
                      {p.bullets.map(b => (
                        <li key={b} className="flex items-start gap-2 text-xs text-muted-foreground">
                          <div className={`w-1 h-1 rounded-full shrink-0 mt-1.5 ${p.barColor}`} />
                          {b}
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                );
              })}
            </div>

            {/* "Under your name" callout bar */}
            <motion.div
              variants={fadeUp}
              className="mt-8 rounded-2xl border border-violet-500/25 bg-violet-500/5 px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4">
                <motion.div
                  className="w-10 h-10 rounded-full border border-violet-500/40 bg-violet-500/10 flex items-center justify-center shrink-0"
                  animate={{ rotate: [0, 5, -5, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Globe className="w-5 h-5 text-violet-400" />
                </motion.div>
                <div>
                  <div className="font-semibold text-sm">All six products ship under your brand name</div>
                  <div className="text-xs text-muted-foreground mt-0.5">No Guardian Posse logo, no GP domain, no GP receipts visible to your end clients.</div>
                </div>
              </div>
              <button
                onClick={() => setActiveTier("professional")}
                className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
              >
                Get the full stack <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── What's included (feature grid) ── */}
      <section className="py-16 px-6 border-b border-border/50">
        <div className="mx-auto max-w-5xl">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="text-center mb-10">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2">What's included</div>
              <h2 className="font-display text-2xl font-bold">Everything you need to go to market</h2>
            </motion.div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {FEATURES.map(f => {
                const Icon = f.Icon;
                return (
                  <motion.div
                    key={f.title}
                    variants={fadeUp}
                    whileHover={{ y: -3, transition: { duration: 0.2 } }}
                    className="rounded-xl border border-border bg-card/50 p-5"
                  >
                    <div className="w-9 h-9 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mb-3">
                      <Icon className="w-4 h-4 text-violet-400" />
                    </div>
                    <div className="font-semibold text-sm mb-1.5">{f.title}</div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{f.body}</p>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section className="py-16 px-6 border-b border-border/50">
        <div className="mx-auto max-w-5xl">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="text-center mb-10">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2">Partner pricing</div>
              <h2 className="font-display text-2xl font-bold mb-3">Start with a deposit. Own the partnership.</h2>
              <p className="text-sm text-muted-foreground max-w-xl mx-auto">
                The one-time deposit initiates your partner agreement. Ongoing licensing is billed annually by contract.
                Stripe-secured. Signed agreement delivered within 2 business days.
              </p>
            </motion.div>
            <div className="grid md:grid-cols-3 gap-5">
              {TIERS.map(t => (
                <motion.div
                  key={t.id}
                  variants={fadeUp}
                  whileHover={{ y: -4, transition: { duration: 0.2 } }}
                  className={`relative rounded-2xl border p-6 flex flex-col ${t.highlight ? `${t.borderColor} ${t.bgColor} ring-1 ring-violet-500/20` : "border-border bg-card/50"}`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <div className={`text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border mb-2 inline-block ${t.borderColor} ${t.bgColor} ${t.color}`}>
                        {t.badge}
                      </div>
                      <div className="font-display font-bold text-lg">{t.name}</div>
                    </div>
                  </div>
                  <div className={`font-display text-3xl font-bold mb-1 ${t.color}`}>{t.price}</div>
                  <div className="text-xs text-muted-foreground mb-5">{t.priceNote}</div>
                  <ul className="flex flex-col gap-2 mb-6 flex-1">
                    {t.items.map(item => (
                      <li key={item} className="flex items-start gap-2 text-xs">
                        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${t.color}`} />
                        <span className="text-muted-foreground">{item}</span>
                      </li>
                    ))}
                  </ul>
                  {t.id === "enterprise" ? (
                    <a
                      href="/#book"
                      className={`flex items-center justify-center gap-2 rounded-lg border ${t.borderColor} ${t.bgColor} ${t.color} px-4 py-2.5 text-sm font-semibold hover:opacity-80 transition-opacity`}
                    >
                      <CalendarDays className="w-4 h-4" /> {t.cta}
                    </a>
                  ) : (
                    <button
                      onClick={() => setActiveTier(t.id as Tier)}
                      className={`flex items-center justify-center gap-2 rounded-lg border ${t.highlight ? "border-violet-500/50 bg-violet-500/20 text-violet-300 hover:bg-violet-500/30" : `${t.borderColor} ${t.bgColor} ${t.color} hover:opacity-80`} px-4 py-2.5 text-sm font-semibold transition-all`}
                    >
                      {t.cta} <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Assurances ── */}
      <section className="py-12 px-6 border-b border-border/50">
        <div className="mx-auto max-w-4xl">
          <motion.div {...rv} variants={stagger} className="grid sm:grid-cols-3 gap-6">
            {[
              { icon: Lock, title: "Stripe-secured checkout", body: "Your card information never touches our servers. All payments processed by Stripe with full PCI DSS compliance." },
              { icon: Scale, title: "Signed agreement within 2 days", body: "Deposit initiates the partner onboarding. Signed White-Label Partner Agreement delivered by Kojie Collins within 2 business days." },
              { icon: ShieldCheck, title: "IP protected by 600 filings", body: "The full Guardian Posse, LLC patent portfolio backs every white-label deployment. Your clients inherit that moat." },
            ].map(a => {
              const Icon = a.icon;
              return (
                <motion.div key={a.title} variants={fadeUp} className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm mb-1">{a.title}</div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{a.body}</p>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* ── Footer CTA ── */}
      <section className="py-12 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div {...rv} variants={stagger}>
            <motion.h2 variants={fadeUp} className="font-display text-2xl font-bold mb-3">
              Questions before you commit?
            </motion.h2>
            <motion.p variants={fadeUp} className="text-sm text-muted-foreground mb-6 max-w-lg mx-auto">
              Book a 30-minute discovery call with Kojie. We'll walk through the brand configuration,
              evidence archive setup, and deployment timeline for your first facility client.
            </motion.p>
            <motion.div variants={fadeUp} className="flex flex-wrap gap-3 justify-center">
              <a
                href="/#book"
                className="inline-flex items-center gap-2 rounded-lg bg-primary/20 border border-primary/40 px-6 py-3 text-sm font-semibold text-primary hover:bg-primary/30 transition-colors"
              >
                <CalendarDays className="w-4 h-4" /> Book a discovery call
              </a>
              <a
                href={`${BASE}/whitelabel-policy`}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <Scale className="w-4 h-4" /> Read the full policy
              </a>
              <a
                href={`${BASE}/partners/brown-ai`}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <ExternalLink className="w-4 h-4" /> Brown Federal Services story
              </a>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── Checkout modal ── */}
      {activeTier && <CheckoutForm tier={activeTier} onClose={() => setActiveTier(null)} />}
    </div>
  );
}
