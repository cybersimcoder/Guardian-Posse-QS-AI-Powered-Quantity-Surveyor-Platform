import { useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Atom, Calculator, Briefcase, Cog, ArrowRight, Shield,
  Sparkles, CheckCircle2, CalendarDays, Zap, Radiation, Radio, Scale,
  ShieldCheck, ArrowUpRight, Network, Lock, Bot, Building2,
  PenLine, Users, TrendingUp, ClipboardList, Sigma,
} from "lucide-react";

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
      data-url={`${CALENDLY_URL}?hide_gdpr_banner=1&background_color=0b0f14&text_color=e6edf3&primary_color=f97316`}
      style={{ minWidth: "320px", height: "720px" }}
    />
  );
}

type Product = {
  title: string;
  tagline: string;
  description: string;
  href: string;
  icon: typeof Atom;
  accent: string;
  badge?: string;
  bullets: string[];
};

const PRODUCTS: Product[] = [
  {
    title: "Kojie Tools",
    tagline: "263 free engineering calculators",
    description:
      "Nuclear D&D (DCGL, MARSSIM WRS, ALARA), electrical (arc flash IEEE 1584, NEC), piping (ASME B31.3, API 520), structural, HVAC, project controls (EVM), and ICS cybersecurity. No account required.",
    href: "/kojie-tools/",
    icon: Calculator,
    accent: "text-primary border-primary/30 hover:border-primary",
    badge: "Free",
    bullets: ["263 calculators", "178 standards indexed", "No sign-up"],
  },
  {
    title: "Guardian QS",
    tagline: "MARSSIM Final Status Survey platform",
    description:
      "Purpose-built nuclear decommissioning project management with 4-agent AI consensus, DCGL tracking, photo documentation, EVM, Monte Carlo risk, and NRC-ready FSS reports.",
    href: "/dashboard",
    icon: Atom,
    accent: "text-emerald-400 border-emerald-400/30 hover:border-emerald-400",
    bullets: ["4-agent consensus", "Crypto-signed audit", "NRC-ready FSS"],
  },
  {
    title: "Kojie Talent Scout",
    tagline: "AI sourcing for engineering recruiting",
    description:
      "Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus a feedback-driven AI scout for nuclear, engineering, and ICS-cybersecurity hiring.",
    href: "/talent-scout/",
    icon: Briefcase,
    accent: "text-cyan-400 border-cyan-400/30 hover:border-cyan-400",
    badge: "Beta",
    bullets: ["5 board APIs", "Apollo + Hunter", "AI scout agents"],
  },
  {
    title: "AutoSpec",
    tagline: "Automation engineering calculators",
    description:
      "SIL/PFD, LOPA, hazardous area classification, PSM/RMP, VFD sizing, alarm rationalization (ISA-18.2), robot safety distance, and PID tuning — for process and discrete automation engineers.",
    href: "/autospec/",
    icon: Cog,
    accent: "text-orange-400 border-orange-400/30 hover:border-orange-400",
    badge: "Free",
    bullets: ["ISA-61511 SIL", "IEC 62443", "NEC 505 / IEC 60079"],
  },
  {
    title: "GP Nuclear Cybersecurity",
    tagline: "Plant digital asset protection",
    description:
      "Nuclear-sector cybersecurity for operators, EPCs, and DOE contractors — critical-digital-asset inventories, supply-chain assurance, and program documentation aligned to 10 CFR 73.54, NEI 08-09, and NRC RG 5.71.",
    href: "https://gpcybersecurity.com",
    icon: Radiation,
    accent: "text-red-400 border-red-400/30 hover:border-red-400",
    badge: "Sibling",
    bullets: ["10 CFR 73.54", "NEI 08-09", "NRC RG 5.71"],
  },
  {
    title: "Ark-Tos Cybersecurity",
    tagline: "KAIROS agentic AI · offensive cyber & forensics",
    description:
      "Our partner and brothers at Ark-Tos. Founder Chris Grauel brings the KAIROS agentic AI architecture, AI workflow automation, and court-qualified offensive cybersecurity and forensics to the Guardian Posse™ network.",
    href: "https://ark-tos.com/",
    icon: ShieldCheck,
    accent: "text-lime-400 border-lime-400/30 hover:border-lime-400",
    badge: "Partner",
    bullets: ["KAIROS agentic AI", "Court-qualified cyber", "AI workflow automation"],
  },
  {
    title: "Guardian Posse VeriGate",
    tagline: "Live frame integrity · PCM codec · 4× telemetry",
    description:
      "AtomBeam NeurPac PCM-I–XII pipeline running live: GCQ codebook compaction, APWR wear-aware rotation, TRP temporal residual prediction. VeriGate 5-family frame integrity gate — CRTA chain, GOP Merkle, pHash temporal chain, codec allowlist, sequence gap — proven sub-millisecond on the same server. Linac Optical Lab demonstrates bit-exact HD radiographic frame custody. Cross-node swarm consensus, Rules of Engagement, and Leap A mission seeding all live.",
    href: "/atombeam-grid/",
    icon: Radio,
    accent: "text-sky-400 border-sky-400/30 hover:border-sky-400",
    badge: "Sibling",
    bullets: ["PCM-I–XII live", "5-family VeriGate gate", "NDE / C2 / grid"],
  },
  {
    title: "Verified Legal AI",
    tagline: "A chain of custody for legal reasoning",
    description:
      "Every claim traced to primary authority, every citation independently verified before it reaches a lawyer. A multi-agent verification gate catches hallucinated cites, flags overruled law, and red-teams the reasoning — the same independent-verification discipline applied to legal work.",
    href: "/verified-legal-ai/",
    icon: Scale,
    accent: "text-indigo-400 border-indigo-400/30 hover:border-indigo-400",
    badge: "New",
    bullets: ["Citation verification", "Good-law check", "Provenance & confidence"],
  },
  {
    title: "GPWriter",
    tagline: "AI writing assistant",
    description:
      "An AI writing assistant for drafting, editing, and refining copy — from long-form documents to short marketing and outreach text. A sibling product in the Guardian Posse™ network.",
    href: "https://gpwriter.com",
    icon: PenLine,
    accent: "text-violet-400 border-violet-400/30 hover:border-violet-400",
    badge: "Sibling",
    bullets: ["Drafting & editing", "Tone control", "Long-form support"],
  },
  {
    title: "Discover New Leads",
    tagline: "CRM & lead generation",
    description:
      "A CRM and lead-generation tool for finding, organizing, and tracking prospects through the sales pipeline. A sibling product in the Guardian Posse™ network.",
    href: "https://discovernewleads.com",
    icon: Users,
    accent: "text-teal-400 border-teal-400/30 hover:border-teal-400",
    badge: "Sibling",
    bullets: ["Lead sourcing", "Pipeline tracking", "Contact management"],
  },
  {
    title: "Velocity Capital Growth",
    tagline: "Stock & crypto trading",
    description:
      "A trading tool for stocks and crypto — market tracking and trade workflows for active investors. A sibling product in the Guardian Posse™ network.",
    href: "https://velocitycapitalgrowth.com",
    icon: TrendingUp,
    accent: "text-amber-400 border-amber-400/30 hover:border-amber-400",
    badge: "Sibling",
    bullets: ["Stocks & crypto", "Market tracking", "Trade workflows"],
  },
  {
    title: "Prism PM",
    tagline: "Project management software",
    description:
      "Project management software for planning, tracking, and delivering work — organizing tasks, schedules, and teams from kickoff to close-out. A sibling product in the Guardian Posse™ network.",
    href: "https://prismpm.app",
    icon: ClipboardList,
    accent: "text-fuchsia-400 border-fuchsia-400/30 hover:border-fuchsia-400",
    badge: "Sibling",
    bullets: ["Task & schedule tracking", "Team collaboration", "Project dashboards"],
  },
  {
    title: "sovereign144",
    tagline: "The verification math engine",
    description:
      "The math layer behind every Guardian Posse™ verified-AI product. Multiple models are reduced to a weighted consensus, outliers rejected (Iglewicz–Hoaglin Z), agreement gated (Fleiss κ), variance bounded (CV), and the result sealed into a sha256-chained receipt — the Truth Algorithm that produces each run's verification hash.",
    href: "https://sovereign144.com",
    icon: Sigma,
    accent: "text-blue-400 border-blue-400/30 hover:border-blue-400",
    badge: "Engine",
    bullets: ["CV · Z-score · Fleiss κ", "sha256-chained receipts", "Multi-agent consensus"],
  },
];

export default function Hub() {
  useEffect(() => {
    document.title =
      "Kojie.works — Verified AI Systems for Nuclear, Engineering & Recruiting";
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-background/95">
      <SiteMeta
        title="Kojie.works — Verified AI Systems for Nuclear, Engineering & Recruiting"
        description="Kojie.works is the home of Verified AI Systems by Guardian Posse, LLC. 263 free engineering calculators, Guardian QS MARSSIM nuclear decommissioning, AI talent sourcing, and AutoSpec automation engineering — all built on 4-agent AI verification."
        canonical="https://kojie.works/"
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/50">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-28 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
            <Sparkles className="h-3.5 w-3.5" />
            Verified AI Systems · PCM-I–XII · VeriGate · Multi-Agent Consensus
          </div>
          <img
            src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
            alt="Guardian Posse"
            className="mx-auto mb-6 h-28 w-28 sm:h-36 sm:w-36 object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.25)]"
          />
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-foreground">
            Guardian Posse<span className="text-primary">™</span>
          </h1>
          <p className="mt-3 text-sm sm:text-base font-semibold text-foreground/80 tracking-wide">
            Nuclear Cybersecurity · VeriGate Frame Integrity · Data Center Operations
          </p>
          <div className="mt-4 inline-flex items-center gap-2.5 text-xs sm:text-sm font-mono uppercase tracking-widest text-muted-foreground">
            <span className="font-bold text-foreground">
              Guardian Posse<span className="text-primary">™</span>
            </span>
            <span className="text-border">×</span>
            <a
              href={`${import.meta.env.BASE_URL}partners/ark-tos`}
              className="font-bold text-foreground hover:text-primary transition-colors"
            >
              Ark-Tos Cybersecurity
            </a>
          </div>
          <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Every claim independently re-derived. Every frame cryptographically receipted.
            Verified AI math gates, the PCM-I–XII live codec chain, and the VeriGate
            5-family frame integrity gate — serving nuclear decommissioning, engineering,
            recruiting, and operational-edge telemetry — all by{" "}
            <span className="text-foreground font-medium">Guardian Posse, LLC</span>.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              263 free calculators
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              MARSSIM / NUREG-1575
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              PCM-I–XII live codec chain
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              VeriGate · CRTA · Isabelle proved
            </span>
          </div>
        </div>
      </section>

      {/* Products grid */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
            Choose your workspace
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            Nuclear tools, VeriGate frame integrity, legal AI, talent sourcing, automation engineering — each product independently receipted. One verified-AI foundation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PRODUCTS.map((p) => {
            const Icon = p.icon;
            return (
              <a
                key={p.title}
                href={p.href}
                className={`group relative block rounded-xl border bg-card/50 backdrop-blur p-7 transition-all hover:bg-card hover:shadow-lg hover:-translate-y-0.5 ${p.accent}`}
                data-testid={`hub-product-${p.title.toLowerCase().replace(/\s+/g, "-")}`}
              >
                {p.badge && (
                  <span className="absolute top-4 right-4 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-foreground/5 border border-border">
                    {p.badge}
                  </span>
                )}
                <div className={`inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 ${p.accent.split(" ")[0]}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-foreground">
                  {p.title}
                </h3>
                <p className={`mt-1 text-sm font-medium ${p.accent.split(" ")[0]}`}>
                  {p.tagline}
                </p>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  {p.description}
                </p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {p.bullets.map((b) => (
                    <li
                      key={b}
                      className="text-xs px-2 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/50"
                    >
                      {b}
                    </li>
                  ))}
                </ul>
                <div className={`mt-6 inline-flex items-center gap-1.5 text-sm font-medium ${p.accent.split(" ")[0]}`}>
                  Open
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Guardian Posse Web Ecosystem */}
      <section className="border-t border-border/50 bg-background/50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-4">
              <Network className="h-3.5 w-3.5" />
              <span>One owner · one ecosystem</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
              The Guardian Posse<span className="text-primary">™</span> Web Ecosystem
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              Every tool on this site is owned and operated by Guardian Posse, LLC —
              built on one verified-AI discipline, delivered with named partners, and
              held to the compliance standard of gpcybersecurity.com.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-border bg-card/50 p-7">
              <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
                <Shield className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-foreground">We own it</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Guardian QS, Kojie Tools, AutoSpec, Talent Scout, and the
                Guardian Posse VeriGate PCM-I–XII codec + frame integrity work are all
                owned and operated by Guardian Posse, LLC —
                one company, one accountable team, one verification discipline behind
                every product.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card/50 p-7">
              <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
                <Lock className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-foreground">Compliance &amp; security</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Security advisory, compliance posture, and the Campfire Tales field notes
                run out of{" "}
                <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">gpcybersecurity.com</a>.
              </p>
              <a
                href="https://gpcybersecurity.com/campfire-blog"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                data-testid="link-campfire-blog"
              >
                Read the Campfire Tales <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>

            <div className="rounded-xl border border-border bg-card/50 p-7">
              <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-foreground">Named partners</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Built side by side with{" "}
                <a href="/partners/arktos" className="text-primary hover:underline">Ark-Tos</a>{" "}
                for the KAIROS agentic AI architecture and AI workflow automation, and with{" "}
                <a href="https://energration.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Energration</a>{" "}
                for energy and grid modernization.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-primary/30 bg-card/50 p-7">
            <div className="flex items-start gap-4">
              <div className="inline-flex items-center justify-center h-12 w-12 shrink-0 rounded-lg bg-foreground/5 text-primary">
                <Bot className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground">
                  KAIROS &amp; the Guardian Posse — partnered, separate disciplines
                </h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  KAIROS is the Hermes agentic AI software built by our partner
                  Chris Grauel of Ark-Tos for the manufacturing and industrial-automation
                  discipline. It is a software system, not a team of twelve agents — that
                  is the Guardian Posse, the separate twelve-agent software that runs the
                  cybersecurity discipline at gpcybersecurity.com. The two partner without
                  mirroring each other. Across the platform, nothing an AI produces is
                  trusted on its own: Guardian Posse&rsquo;s verified-AI math gates
                  independently re-derive each result before it ships.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured partner — Ark-Tos */}
      <section className="border-t border-border/50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-4">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Featured Partner</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
              Ark-Tos <span className="text-border">×</span>{" "}
              <span className="whitespace-nowrap">
                Guardian Posse<span className="text-primary">™</span>
              </span>
            </h2>
          </div>

          <a
            href="/partners/arktos"
            className="group relative block rounded-xl border border-primary/30 bg-card/50 backdrop-blur p-7 transition-all hover:bg-card hover:border-primary hover:shadow-lg hover:-translate-y-0.5"
            data-testid="hub-partner-arktos"
          >
            <span className="absolute top-4 right-4 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-foreground/5 border border-border">
              Partner
            </span>
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h3 className="mt-5 text-xl font-semibold text-foreground">
              Ark-Tos
            </h3>
            <p className="mt-1 text-sm font-medium text-primary">
              KAIROS agentic AI · AI workflow automation · Offensive cyber &amp; forensics
            </p>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              A featured partner in the Guardian Posse™ network. Founder Chris Grauel
              brings the KAIROS agentic AI architecture, AI workflow automation, offensive
              cybersecurity and forensics, and tactical defense systems — paired with the
              verified-AI math gates of James &ldquo;Kojie&rdquo; Collins. Capabilities
              grounded in a verifiable career record.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {["KAIROS agentic AI", "Court-qualified cyber", "TRL 7 tactical mesh", "VOSB · SBIR/STTR"].map((b) => (
                <li
                  key={b}
                  className="text-xs px-2 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/50"
                >
                  {b}
                </li>
              ))}
            </ul>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              See the partnership
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </a>

          <p className="mt-4 text-center text-sm text-muted-foreground">
            Or visit{" "}
            <a
              href="https://ark-tos.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
              data-testid="hub-partner-arktos-external"
            >
              ark-tos.com
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </p>

          {/* Partner careers — Next Logical Step */}
          <a
            href="/partners/nls"
            className="group relative mt-6 block rounded-xl border border-border bg-card/50 backdrop-blur p-7 transition-all hover:bg-card hover:border-primary hover:shadow-lg hover:-translate-y-0.5"
            data-testid="hub-partner-nls"
          >
            <span className="absolute top-4 right-4 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-emerald-300">
              Now Hiring
            </span>
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-5 text-xl font-semibold text-foreground">
              Next Logical Step
            </h3>
            <p className="mt-1 text-sm font-medium text-primary">
              Construction project controls · Cost engineering
            </p>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              A partner company hiring now. Two open project-controls roles —
              Cost Control Engineer and Cost Control Manager — on data center,
              healthcare, and mission-critical construction. Apply directly to NLS.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {["Procore · Primavera P6", "Earned value (EVM)", "Cost Control Engineer", "Cost Control Manager"].map((b) => (
                <li
                  key={b}
                  className="text-xs px-2 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/50"
                >
                  {b}
                </li>
              ))}
            </ul>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              View open roles
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </a>

          {/* Partner careers — Brown Federal Services */}
          <a
            href="https://www.paycomonline.net/v4/ats/web.php/portal/1FCC9359B4C558ADF97421330EB67CF5/career-page"
            target="_blank"
            rel="noopener noreferrer"
            className="group relative mt-6 block rounded-xl border border-border bg-card/50 backdrop-blur p-7 transition-all hover:bg-card hover:border-primary hover:shadow-lg hover:-translate-y-0.5"
            data-testid="hub-partner-bfs"
          >
            <span className="absolute top-4 right-4 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-emerald-300">
              Featured Partner
            </span>
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-5 text-xl font-semibold text-foreground">
              Brown Federal Services
            </h3>
            <p className="mt-1 text-sm font-medium text-primary">
              Federal mission delivery · Nuclear · Defense · Environmental
            </p>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              A featured partner employer. Brown Federal Services partners with
              DOE, DoD, and federal civilian agencies on nuclear operations,
              environmental remediation, and mission-critical professional
              services. Apply directly on the BFS careers portal.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {["DOE · DoD", "Nuclear operations", "Environmental remediation", "Federal civilian"].map((b) => (
                <li
                  key={b}
                  className="text-xs px-2 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/50"
                >
                  {b}
                </li>
              ))}
            </ul>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              View open roles
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </a>
        </div>
      </section>

      {/* Book a call — Calendly inline */}
      <section id="book" className="border-t border-border/50 bg-background/50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-4">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>30-minute intro call</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Book time with Kojie
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              Talk through your MARSSIM project, Guardian QS rollout, AutoSpec
              calculators, Talent Scout pilot, or a Guardian Posse VeriGate integration —
              PCM-I–XII codec, frame integrity gate, or NeurPac C2 demo.
              Pick any open slot — no forms, no sales pitch.
            </p>
          </div>
          <CalendlyInline />
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Trouble loading?{" "}
            <a
              href={CALENDLY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              Open the booking page directly →
            </a>
          </p>
        </div>
      </section>

      {/* Footer / trust */}
      <section className="border-t border-border/50">
        <div className="mx-auto max-w-6xl px-6 py-10 flex flex-col sm:flex-row gap-4 items-center justify-between text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <span>
              Guardian Posse, LLC · Russellville, AR ·{" "}
              <a
                href="mailto:kojie@kojie.works"
                className="text-foreground hover:text-primary"
              >
                kojie@kojie.works
              </a>
              {" "}· In partnership with{" "}
              <a
                href="https://energration.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground hover:text-primary"
              >
                Energration
              </a>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a href="/about" className="hover:text-foreground">About</a>
            <a href="/legal" className="hover:text-foreground">Legal</a>
            <a href="/trust" className="hover:text-foreground">Trust</a>
            <a href="https://gpcybersecurity.com" className="hover:text-foreground" rel="noopener">
              GP Cyber
            </a>
            <a
              href="https://gpcybersecurity.com/campfire-blog"
              className="hover:text-foreground"
              target="_blank"
              rel="noopener noreferrer"
            >
              Campfire Tales
            </a>
            <a
              href="https://energration.com"
              target="_blank"
              className="hover:text-foreground"
              rel="noopener noreferrer"
            >
              Energration
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
