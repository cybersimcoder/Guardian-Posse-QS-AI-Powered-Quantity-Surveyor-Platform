import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  ExternalLink, ArrowRight, CheckCircle2, Terminal, Lock,
  ChevronRight, Zap, ShieldCheck, Layers, Globe, Building2,
  Star, Cpu, Network, X, Loader2, AlertTriangle, Users, BookOpen,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
type BfsPartner = { companyName: string; tagline: string; description: string; website: string; careersUrl: string };
type BfsJob     = { id: number; externalId: string; title: string; location?: string | null; department?: string | null; workType?: string | null; applyUrl: string };

// ─── Animation presets ────────────────────────────────────────────────────────
const EASE = [0.16, 1, 0.3, 1] as const;

// ─── Pricing tiers ────────────────────────────────────────────────────────────
type Tier = "pilot" | "professional";

const TIERS = [
  {
    id: "pilot" as Tier,
    badge: "Start here",
    name: "Pilot Deployment",
    price: "$4,500",
    priceNote: "one-time deposit · 6-month license",
    accent: "cyan",
    borderCls: "border-cyan-500/35",
    bgCls: "bg-cyan-500/6",
    textCls: "text-cyan-400",
    highlight: false,
    items: [
      "Up to 3 nuclear / DOE / federal facility deployments",
      "SpiderClaw offline CMMC compliance agent",
      "AIGoverner™ RTOS SDK — 6-month license",
      "VeriGate cryptographic evidence chain",
      "PCM^RTOS governance seal on every project action",
      "White-label branding overlay",
      "NRC 73.54 + CMMC L1 evidence archive",
      "Email onboarding + deployment playbook",
      "Signed Partner Agreement within 2 business days",
    ],
    cta: "Start Pilot Deployment",
  },
  {
    id: "professional" as Tier,
    badge: "Most popular",
    name: "Professional Deployment",
    price: "$9,500",
    priceNote: "one-time deposit · 12-month license",
    accent: "violet",
    borderCls: "border-violet-500/40",
    bgCls: "bg-violet-500/6",
    textCls: "text-violet-400",
    highlight: true,
    items: [
      "Up to 15 nuclear / DOE / federal facility deployments",
      "SpiderClaw offline agent — all sites",
      "AIGoverner™ RTOS SDK — 12-month license",
      "VeriGate + OTComply SDK Bridge (FAM-OB)",
      "PCM^RTOS governance chain across all deployments",
      "Full white-label branding + custom domain",
      "CMMC L1 + L2 + NRC 73.54 unified evidence archive",
      "Priority onboarding + deployment engineering support",
      "Nucleus codec >90% telemetry compression",
      "Quarterly posture review with Guardian Posse team",
      "Signed Partner Agreement within 2 business days",
    ],
    cta: "Start Professional Deployment",
  },
  {
    id: "enterprise" as const,
    badge: "Custom",
    name: "Enterprise Deployment",
    price: "Contact",
    priceNote: "tailored to program scope",
    accent: "amber",
    borderCls: "border-amber-500/30",
    bgCls: "bg-amber-500/5",
    textCls: "text-amber-400",
    highlight: false,
    items: [
      "Unlimited facility deployments",
      "Dedicated white-label environment",
      "CMMC L1+L2 + NRC 73.54 + IEC 62443",
      "Federal contracting vehicle support (via BFS)",
      "SLA + dedicated account team",
      "Executive quarterly reviews",
      "On-site deployment engineering",
    ],
    cta: "Book a Discovery Call",
  },
];

// ─── 4-Phase delivery breakdown ───────────────────────────────────────────────
const PHASES = [
  {
    num: "01", label: "Discovery & Readiness", accent: "cyan",
    items: ["Site assessment + data mapping", "CMMC gap analysis", "FedRAMP boundary scoping", "NRC 73.54 applicability review"],
  },
  {
    num: "02", label: "Platform Deployment", accent: "sky",
    items: ["Guardian QS on-prem install", "SpiderClaw offline agent setup", "VeriGate evidence chain commissioning", "PCM^RTOS governance boot sequence"],
  },
  {
    num: "03", label: "AI Governance Integration", accent: "violet",
    items: ["AIGoverner™ RTOS integration", "OTComply SDK Bridge wiring", "4× AI agent consensus layer", "Cryptographic receipt chain go-live"],
  },
  {
    num: "04", label: "Continuous Compliance", accent: "green",
    items: ["SpiderClaw continuous CMMC monitoring", "Automated POAM + evidence generation", "VeriGate-sealed audit deliverables", "Posture reviews + POA&M pipeline"],
  },
];

const ACCENT_COLORS: Record<string, string> = {
  cyan:   "text-cyan-400 border-cyan-500/30 bg-cyan-500/6",
  sky:    "text-sky-400 border-sky-500/30 bg-sky-500/6",
  violet: "text-violet-400 border-violet-500/30 bg-violet-500/6",
  green:  "text-green-400 border-green-500/30 bg-green-500/6",
  amber:  "text-amber-400 border-amber-500/30 bg-amber-500/6",
};

// ─── Why it matters — 5 conviction points ────────────────────────────────────
const WHY = [
  { icon: ShieldCheck, title: "900+ filed inventions. Not slides.",        accent: "cyan",   body: "The PCM receipt chain, VeriGate, SpiderClaw, and AIGoverner™ are backed by 900+ patent-pending inventions across 100+ families — a 12-agent hive mind governing every output. DOE and NRC auditors re-derive the proof — they don't take your word for it." },
  { icon: Cpu,         title: "Governance at actuator speed.",            accent: "violet", body: "AIGoverner™ RTOS evaluates every AI output against four policy slots before it reaches the actuator. If any slot fails, the output is killed — not logged. That is real-time governance, not after-action reporting." },
  { icon: Network,     title: "Offline by design, not by afterthought.",  accent: "green",  body: "Nuclear and classified environments are air-gapped. Every component in this stack was built to run without a cloud connection — SpiderClaw, VeriGate, Guardian QS, and AIGoverner™ all function fully offline." },
  { icon: Layers,      title: ">90% telemetry compression.",             accent: "amber",  body: "The Nucleus codec compresses compliance telemetry more than 90% before it moves across bandwidth-constrained facility networks. Less pipe required. Same evidence weight." },
  { icon: Globe,       title: "Federal contracting vehicle through BFS.", accent: "sky",    body: "Brown Federal Services brings existing DOE program office relationships and a federal contracting vehicle. The technology stack is ready. The delivery wrapper is already in place." },
];

// ─── Checkout modal ───────────────────────────────────────────────────────────
function CheckoutModal({ tier, onClose }: { tier: Tier; onClose: () => void }) {
  const [email, setEmail]     = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const tierObj = TIERS.find(t => t.id === tier)!;

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/stripe/whitelabel-checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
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
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 340, damping: 28 } }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        className="relative w-full max-w-md bg-background border border-border rounded-2xl shadow-2xl p-6"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-7 h-7 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        <div className={`text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border mb-4 inline-block ${tierObj.borderCls} ${tierObj.bgCls} ${tierObj.textCls}`}>
          {tierObj.name}
        </div>
        <h2 className="text-xl font-display font-bold mb-1">{tierObj.price} Deployment Deposit</h2>
        <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
          {tierObj.priceNote} — initiates the BFS AI Services deployment process and the Guardian Posse Partner Agreement.
          You will receive a countersigned agreement within 2 business days.
        </p>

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
            {loading ? "Redirecting to Stripe…" : "Continue to Stripe →"}
          </button>
          <p className="text-[10px] text-center text-muted-foreground/60">
            Secured by Stripe. Your card details never touch our servers.{" "}
            <a href="https://kojie.works/legal?tab=payments" target="_blank" rel="noreferrer" className="underline hover:text-muted-foreground transition-colors">Refund policy</a>
          </p>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function BrownAi() {
  const reduce = useReducedMotion();
  const rv = reduce ? {} : {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.5, ease: EASE },
  };

  const [partner, setPartner] = useState<BfsPartner | null>(null);
  const [jobs,    setJobs]    = useState<BfsJob[]>([]);
  const [checkout, setCheckout] = useState<Tier | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/recruiting/partner-brown-ai/featured`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d) return;
        setPartner(d.partner ?? null);
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground" style={{ fontFamily: "'Raleway', system-ui, sans-serif" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&display=swap" />
      <SiteMeta
        title="BFS AI Services — Guardian Posse Federal Deployment Invention"
        description="BFS AI Services (Brown Federal Services) deploys the Guardian Posse AI-governed stack into DOE and NRC program offices. PCM receipt chain. 600 filed inventions. Priced and ready."
      />

      {/* ── PCM top rule ── */}
      <div style={{ height: 3, background: "linear-gradient(90deg, transparent 0%, #00c8a0 30%, #d4a843 70%, transparent 100%)" }} />

      {/* ── Breadcrumb ── */}
      <div className="border-b border-border/40 px-6 py-3 text-xs font-mono text-muted-foreground">
        <div className="max-w-6xl mx-auto flex items-center gap-1.5">
          <Link href="/" className="hover:text-foreground transition-colors">Home</Link>
          <ChevronRight className="w-3 h-3" />
          <Link href="/jobs" className="hover:text-foreground transition-colors">Jobs</Link>
          <ChevronRight className="w-3 h-3" />
          <span className="text-cyan-400">BFS AI Services</span>
        </div>
      </div>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/50 py-20 px-6">
        {/* grid pattern */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.025] pointer-events-none"
          style={{
            backgroundImage: "linear-gradient(to right,currentColor 1px,transparent 1px),linear-gradient(to bottom,currentColor 1px,transparent 1px)",
            backgroundSize: "40px 40px",
            color: "#00c8a0",
            maskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
            WebkitMaskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
          }}
        />
        {/* glow blobs */}
        <div className="absolute top-0 left-1/4 w-[700px] h-[400px] bg-cyan-500/5 blur-[130px] rounded-full pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[300px] bg-yellow-500/4 blur-[120px] rounded-full pointer-events-none" />

        <div className="relative mx-auto max-w-6xl">
          <motion.div {...rv}>
            {/* Invention badge row */}
            <div className="flex flex-wrap items-center gap-3 mb-8">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/6 text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-400">
                <Zap className="w-3 h-3" /> Guardian Posse™ Invention · Federal Deployment
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-yellow-500/25 bg-yellow-500/5 text-[10px] font-mono uppercase tracking-[0.2em] text-yellow-500/80">
                600 Patent-Pending Inventions · PCM Receipt Chain
              </div>
            </div>

            {/* H1 */}
            <div className="flex flex-col lg:flex-row lg:items-end gap-8 mb-8">
              <div className="flex-1">
                <h1
                  className="font-bold tracking-tight mb-4 leading-[1.08]"
                  style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(40px, 6vw, 72px)", fontWeight: 700 }}
                >
                  <span style={{ color: "#00c8a0" }}>BFS AI Services</span>
                  <br />
                  <span className="text-foreground/90">Federal AI — Deployed.</span>
                </h1>
                <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
                  {partner?.tagline ?? "Brown Federal Services brings Guardian Posse's AI-governed stack directly into DOE program offices and nuclear D&D sites — sealed by the PCM receipt chain from day one."}
                </p>
              </div>

              {/* Hero CTAs */}
              <div className="shrink-0 flex flex-col gap-3 lg:mb-2">
                <button
                  onClick={() => setCheckout("professional")}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-cyan-500/40 bg-cyan-500/12 text-cyan-300 font-bold text-sm hover:bg-cyan-500/22 transition-all whitespace-nowrap"
                >
                  <Star className="w-4 h-4" /> Start Professional — $9,500
                </button>
                <button
                  onClick={() => setCheckout("pilot")}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-border bg-card text-muted-foreground font-medium text-sm hover:text-foreground hover:border-border/80 transition-all whitespace-nowrap"
                >
                  <Building2 className="w-4 h-4" /> Start Pilot — $4,500
                </button>
                <a
                  href="https://www.paycomonline.net/v4/ats/web.php/portal/1FCC9359B4C558ADF97421330EB67CF5/career-page"
                  target="_blank" rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-emerald-400 transition-colors"
                >
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
                  </span>
                  Now Hiring — BFS Careers <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-border/40">
              {[
                { n: "600",    label: "Patent-pending inventions" },
                { n: "4×",     label: "AI agent consensus layer"  },
                { n: "CMMC",   label: "L1 + L2 evidence chain"    },
                { n: "Air-gap",label: "Ready on day one"          },
              ].map(({ n, label }) => (
                <div key={label}>
                  <div className="text-2xl font-bold" style={{ fontFamily: "'Cormorant Garamond', serif", color: "#00c8a0" }}>{n}</div>
                  <div className="text-[11px] text-muted-foreground font-mono mt-0.5">{label}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Why this is different ── */}
      <section className="border-b border-border/50 py-16 px-6">
        <div className="mx-auto max-w-6xl">
          <motion.div {...rv} className="mb-10">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.2em] mb-3" style={{ color: "#d4a843" }}>
              Why Guardian Posse · Why BFS · Why now
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif" }} className="text-3xl md:text-4xl font-bold mb-3">
              Five reasons this is different<br />
              <span style={{ color: "#00c8a0" }}>from every other federal AI pitch.</span>
            </h2>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {WHY.map(({ icon: Icon, title, accent, body }, i) => {
              const cls = ACCENT_COLORS[accent];
              return (
                <motion.div
                  key={title}
                  {...rv}
                  style={!reduce ? { transitionDelay: `${i * 0.07}s` } : {}}
                  className="rounded-xl border border-border bg-card/40 p-5"
                >
                  <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border mb-4 ${cls.split(" ").slice(1).join(" ")}`}>
                    <Icon className={`w-4 h-4 ${cls.split(" ")[0]}`} />
                  </div>
                  <h3 className="font-bold text-sm mb-2 leading-tight">{title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 4-Phase delivery ── */}
      <section className="border-b border-border/50 py-16 px-6 bg-card/20">
        <div className="mx-auto max-w-6xl">
          <motion.div {...rv} className="text-center mb-12">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.2em] text-cyan-400 mb-3">
              What we deploy · Phase by phase
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif" }} className="text-3xl md:text-4xl font-bold">
              From site assessment to{" "}
              <span style={{ color: "#00c8a0" }}>continuous compliance.</span>
            </h2>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PHASES.map((ph, i) => {
              const cls = ACCENT_COLORS[ph.accent];
              return (
                <motion.div
                  key={ph.num}
                  {...rv}
                  style={!reduce ? { transitionDelay: `${i * 0.09}s` } : {}}
                  className="rounded-xl border border-border bg-card/50 p-5"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${cls.split(" ").slice(1).join(" ")}`}>
                      PHASE {ph.num}
                    </span>
                  </div>
                  <h3 className={`font-bold text-sm mb-3 ${cls.split(" ")[0]}`}>{ph.label}</h3>
                  <ul className="space-y-2">
                    {ph.items.map(item => (
                      <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground">
                        <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0 text-foreground/25" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section className="border-b border-border/50 py-16 px-6">
        <div className="mx-auto max-w-6xl">
          <motion.div {...rv} className="text-center mb-12">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.2em] mb-3" style={{ color: "#d4a843" }}>
              Transparent pricing · No discovery calls required
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif" }} className="text-3xl md:text-4xl font-bold">
              What it costs.{" "}
              <span style={{ color: "#d4a843" }}>What it includes.</span>
            </h2>
            <p className="mt-3 text-muted-foreground max-w-xl mx-auto text-sm leading-relaxed">
              Deposits initiate the Partner Agreement process. A signed agreement is delivered within 2 business days. No retainer, no monthly fee during the deployment window.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-5">
            {TIERS.map((tier, i) => (
              <motion.div
                key={tier.id}
                {...rv}
                style={!reduce ? { transitionDelay: `${i * 0.08}s` } : {}}
                className={`relative rounded-2xl border p-6 flex flex-col ${tier.borderCls} ${tier.bgCls} ${tier.highlight ? "ring-1 ring-violet-500/30 shadow-[0_0_40px_-12px_rgba(139,92,246,0.25)]" : ""}`}
              >
                {tier.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest border border-violet-500/40 bg-background text-violet-400">
                    Most popular
                  </div>
                )}
                <div className={`text-[10px] font-mono uppercase tracking-[0.18em] mb-3 ${tier.textCls}`}>{tier.badge}</div>
                <h3 className="font-bold text-lg mb-1" style={{ fontFamily: "'Cormorant Garamond', serif" }}>{tier.name}</h3>
                <div className="mb-4">
                  <span className={`text-3xl font-bold ${tier.textCls}`} style={{ fontFamily: "'Cormorant Garamond', serif" }}>{tier.price}</span>
                  <span className="text-xs text-muted-foreground ml-2">{tier.priceNote}</span>
                </div>

                <ul className="space-y-2 mb-6 flex-1">
                  {tier.items.map(item => (
                    <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${tier.textCls}`} />
                      {item}
                    </li>
                  ))}
                </ul>

                {tier.id === "enterprise" ? (
                  <a
                    href="https://brownfederalservices.com"
                    target="_blank" rel="noreferrer"
                    className={`inline-flex items-center justify-center gap-2 w-full rounded-lg border py-2.5 text-sm font-semibold transition-all ${tier.borderCls} ${tier.bgCls} ${tier.textCls} hover:opacity-80`}
                  >
                    {tier.cta} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    onClick={() => setCheckout(tier.id as Tier)}
                    className={`inline-flex items-center justify-center gap-2 w-full rounded-lg border py-2.5 text-sm font-semibold transition-all ${tier.borderCls} ${tier.bgCls} ${tier.textCls} hover:opacity-80`}
                  >
                    <Lock className="w-3.5 h-3.5" /> {tier.cta}
                  </button>
                )}
              </motion.div>
            ))}
          </div>

          <motion.p {...rv} className="text-center text-xs text-muted-foreground/60 mt-6 font-mono">
            Powered by Stripe · Deposits applied toward first-year license fees · Refund policy in Partner Agreement
          </motion.p>
        </div>
      </section>

      {/* ── Open Roles ── */}
      {jobs.length > 0 && (
        <section className="border-b border-border/50 py-16 px-6 bg-card/20">
          <div className="mx-auto max-w-6xl">
            <motion.div {...rv} className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <div className="text-[10.5px] font-mono uppercase tracking-[0.2em] text-emerald-400 mb-2">BFS AI Services · Now Hiring</div>
                <h2 style={{ fontFamily: "'Cormorant Garamond', serif" }} className="text-2xl md:text-3xl font-bold">
                  Open roles — federal AI deployment
                </h2>
              </div>
              <a
                href="https://www.paycomonline.net/v4/ats/web.php/portal/1FCC9359B4C558ADF97421330EB67CF5/career-page"
                target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/6 text-emerald-400 text-sm font-medium hover:bg-emerald-500/12 transition-all whitespace-nowrap"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                All BFS openings <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </motion.div>

            <div className="flex flex-col gap-3">
              {jobs.map((j) => (
                <motion.div key={j.id} {...rv} className="flex items-center gap-4 rounded-xl border border-border bg-card/50 px-5 py-4">
                  <div className="shrink-0 w-9 h-9 rounded-lg border border-cyan-500/25 bg-cyan-500/6 flex items-center justify-center">
                    <Users className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm truncate">{j.title}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "BFS AI Services"}
                    </div>
                  </div>
                  <a
                    href={j.applyUrl}
                    target="_blank" rel="noreferrer"
                    className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:underline"
                  >
                    Apply <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Bottom CTA ── */}
      <section className="py-20 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div {...rv}>
            <div className="text-[10.5px] font-mono uppercase tracking-[0.2em] mb-4" style={{ color: "#d4a843" }}>
              Guardian Posse™ · BFS AI Services · Ready now
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif" }} className="text-3xl md:text-4xl font-bold mb-4">
              The stack is built.<br />
              <span style={{ color: "#00c8a0" }}>The delivery partner is in place.</span>
            </h2>
            <p className="text-muted-foreground text-base leading-relaxed mb-8 max-w-xl mx-auto">
              600 filed inventions. A federal contracting vehicle. An offline-first AI governance stack that runs inside air-gapped nuclear facilities from day one.
              No build-up required. Deploy starts at $4,500.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setCheckout("professional")}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-lg font-bold text-sm transition-all"
                style={{ background: "rgba(0,200,160,0.15)", border: "1px solid rgba(0,200,160,0.4)", color: "#00c8a0" }}
              >
                <Star className="w-4 h-4" /> Professional — $9,500
              </button>
              <button
                onClick={() => setCheckout("pilot")}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-lg border border-border bg-card text-muted-foreground font-semibold text-sm hover:text-foreground transition-all"
              >
                <Building2 className="w-4 h-4" /> Pilot — $4,500
              </button>
              <a
                href="https://brownfederalservices.com"
                target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                brownfederalservices.com <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Checkout modal ── */}
      <AnimatePresence>
        {checkout && <CheckoutModal tier={checkout} onClose={() => setCheckout(null)} />}
      </AnimatePresence>

      {/* ── Footer ── */}
      <div style={{ height: 3, background: "linear-gradient(90deg, transparent 0%, #00c8a0 30%, #d4a843 70%, transparent 100%)" }} />
      <footer className="border-t border-border/40 py-5 px-6 text-center text-[11px] font-mono text-muted-foreground tracking-widest">
        GUARDIAN POSSE™ · BFS AI SERVICES · FEDERAL DEPLOYMENT INVENTION
      </footer>
    </div>
  );
}
