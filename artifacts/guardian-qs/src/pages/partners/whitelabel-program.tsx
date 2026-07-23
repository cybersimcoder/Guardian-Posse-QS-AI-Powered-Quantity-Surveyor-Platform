import { useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase } from "@/lib/api";
import {
  Building2, HardDrive, ShieldCheck, Star, Layers, Sparkles,
  CheckCircle2, ArrowLeft, Scale, CalendarDays, ChevronRight,
  Loader2, ExternalLink, AlertTriangle, X, Lock,
} from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};
const stagger: Variants = {
  hidden: {},
  show:   { transition: { staggerChildren: 0.07 } },
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const FEATURES = [
  { Icon: Building2,   title: "Your brand, your domain",       body: "Brown Federal Services Compliance Platform — powered silently by Guardian Posse. Your logo, your domain, your evidence archive name." },
  { Icon: HardDrive,   title: "Offline-first by default",      body: "Nuclear facilities are air-gapped. The white-label stack runs entirely on-site — no cloud dependency, no data egress, no exceptions." },
  { Icon: ShieldCheck, title: "NRC + CMMC unified evidence",    body: "One tamper-evident archive covers NRC 73.54 and CMMC L1. Auditors from either regulator get the same sealed bundle." },
  { Icon: Star,        title: "600-invention IP moat",         body: "600 filed patent-pending inventions behind the receipt chain. Your clients get that protection without building or maintaining it." },
  { Icon: Layers,      title: "Nucleus >90% compression",      body: "Telemetry compressed >90% before it moves — ideal for bandwidth-limited nuclear facility networks and classified-site constraints." },
  { Icon: Sparkles,    title: "SpiderClaw Phase 6 lab ready",  body: "FDE curriculum Phase 6 already pairs graduates with the SpiderClaw lab. Every graduate is ready to deploy your white-label stack." },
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
    price: "$4,500",
    priceNote: "one-time deposit · 6-month license",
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
      "FDE Phase 6 curriculum integration",
      "Email onboarding support",
    ],
    cta: "Start Pilot Partnership",
  },
  {
    id: "professional",
    name: "Professional Partner",
    badge: "Most popular",
    price: "$9,500",
    priceNote: "one-time deposit · 12-month license",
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
      "FDE Phase 6 curriculum integration",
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
        <h2 className="text-lg font-display font-bold mb-1">{tierObj.price} Deposit</h2>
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
  const [activeTier, setActiveTier] = useState<Tier | null>(null);

  const rv = {
    initial: reduce ? undefined : "hidden",
    whileInView: reduce ? undefined : "show",
    viewport: { once: true, margin: "-60px" },
  } as const;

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

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/50 py-20 px-6">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-500/10 via-transparent to-transparent" />
        <div aria-hidden className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "linear-gradient(to right,currentColor 1px,transparent 1px),linear-gradient(to bottom,currentColor 1px,transparent 1px)", backgroundSize: "44px 44px", color: "var(--primary)", maskImage: "radial-gradient(ellipse at top, black, transparent 70%)", WebkitMaskImage: "radial-gradient(ellipse at top, black, transparent 70%)" }} />
        <motion.div
          {...rv}
          variants={stagger}
          className="relative mx-auto max-w-3xl text-center"
        >
          <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/8 px-4 py-1.5 text-xs font-mono uppercase tracking-widest text-violet-400 mb-6">
            <Building2 className="w-3.5 h-3.5" /> White-Label Partner Program
          </motion.div>
          <motion.h1 variants={fadeUp} className="font-display text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            Deploy Guardian Posse™{" "}
            <span className="text-violet-400">Under Your Brand</span>
          </motion.h1>
          <motion.p variants={fadeUp} className="text-lg text-muted-foreground leading-relaxed mb-8 max-w-2xl mx-auto">
            The full SpiderClaw + AIGoverner™ RTOS compliance stack — white-labeled for nuclear operators, federal
            integrators, and defense contractors. Your logo, your domain, your evidence archive. Guardian Posse powers it silently.
          </motion.p>
          <motion.div variants={fadeUp} className="flex flex-wrap gap-3 justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/50 px-3 py-1 text-xs text-muted-foreground">
              <CheckCircle2 className="w-3 h-3 text-primary" /> 600 filed inventions
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/50 px-3 py-1 text-xs text-muted-foreground">
              <CheckCircle2 className="w-3 h-3 text-primary" /> NRC 73.54 + CMMC L1+L2
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/50 px-3 py-1 text-xs text-muted-foreground">
              <CheckCircle2 className="w-3 h-3 text-primary" /> Air-gap capable
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/50 px-3 py-1 text-xs text-muted-foreground">
              <CheckCircle2 className="w-3 h-3 text-primary" /> No GP branding visible to end clients
            </span>
          </motion.div>
        </motion.div>
      </section>

      {/* ── What's included ── */}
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
                  <motion.div key={f.title} variants={fadeUp} className="rounded-xl border border-border bg-card/50 p-5">
                    <div className="w-9 h-9 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mb-3">
                      <Icon className="w-4.5 h-4.5 text-violet-400" />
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
                  className={`rounded-2xl border p-6 flex flex-col ${t.highlight ? `${t.borderColor} ${t.bgColor} ring-1 ring-violet-500/20` : "border-border bg-card/50"}`}
                >
                  {t.highlight && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      {/* badge handled inline */}
                    </div>
                  )}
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
              { icon: ShieldCheck, title: "IP protected by 600 filings", body: "The full Guardian Posse / Ark-Tos patent portfolio backs every white-label deployment. Your clients inherit that moat." },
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
