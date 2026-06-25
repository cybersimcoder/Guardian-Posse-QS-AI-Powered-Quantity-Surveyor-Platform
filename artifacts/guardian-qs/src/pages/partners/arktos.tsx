import { useEffect } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import {
  ShieldCheck, ArrowUpRight, ArrowRight, Cpu, Crosshair, Radio,
  FileBadge, Building2, ExternalLink, Shield, Bot, Network, Lock,
  Activity, Eye, ScrollText, CheckCircle2, Gauge, Workflow,
} from "lucide-react";

const ARKTOS_URL = "https://ark-tos.com/";
const GP_CYBER_URL = "https://gpcybersecurity.com";
const CAMPFIRE_URL = "https://gpcybersecurity.com/campfire-blog";

/* ---------------------------------------------------------------- data --- */

type Capability = {
  title: string;
  icon: typeof Cpu;
  accent: string;
  points: string[];
};

/**
 * Capabilities below paraphrase the de-identified résumé record for Chris
 * Grauel that already backs the Energration / AtomBeam team page
 * (atombeam-grid/src/data/team.ts, basis: "resume"). Client names and
 * engagement specifics are withheld by request; nothing here is sourced from
 * the confidential ARKTOS investor package, and no figures, customers, or
 * unreleased products from it are reproduced.
 */
const CAPABILITIES: Capability[] = [
  {
    title: "AI Engineering & Automation",
    icon: Cpu,
    accent: "text-primary",
    points: [
      "Claude-based, multi-model LLM workflow automation on a model-agnostic base-agent framework.",
      "Delivered a signed, paid industrial AI configuration-and-quoting system as prime contractor — replacing a competitor solution at roughly a quarter of its cost.",
      "End-to-end system architecture and visualization (JSON + interactive tooling) across large plant networks.",
    ],
  },
  {
    title: "Offensive Security & Forensics",
    icon: Crosshair,
    accent: "text-red-400",
    points: [
      "Founder-led penetration testing and red-team operations for healthcare- and financial-sector clients.",
      "Court-qualified cybersecurity expert — qualification materials accepted by legal counsel.",
      "Incident-response and CSIRT design; network and telemetry forensics to reconstruct events and recover evidence.",
    ],
  },
  {
    title: "Defense Technology & Tactical Systems",
    icon: Radio,
    accent: "text-emerald-400",
    points: [
      "Designed a TRL 7 tactical mesh communication system — mesh radios, ATAK, and drone/UAV reconnaissance integrated.",
      "Embedded and hardware engineering across PCB and 3D-printed prototypes using TRL methodology.",
      "Presented at a defense innovation program.",
    ],
  },
  {
    title: "Product Architecture & IP",
    icon: FileBadge,
    accent: "text-cyan-400",
    points: [
      "Sole inventor on a filed USPTO provisional patent for an advanced plasma energy device.",
      "Architects products end to end across an AI platform, tactical comms, and disaster-recovery documentation lines.",
      "Provisional-stage R&D in plasma physics, graphene, piezoelectric materials, and MHD induction.",
    ],
  },
  {
    title: "Executive Strategy & GovCon",
    icon: Building2,
    accent: "text-orange-400",
    points: [
      "Founder & CEO of a Veteran-Owned Small Business (NAICS 541512).",
      "Positions the VOSB for federal and government markets, including SBIR/STTR pathways.",
      "Customer-facing business development and IP strategy across multiple ventures.",
    ],
  },
];

/**
 * The matrix weaves what Ark-Tos brings (résumé-backed) with the Guardian
 * Posse™ verified-AI discipline. The "Guardian Posse" column describes the
 * verification/agentic layer; per the project's honesty posture, the agents
 * do the work and the math gates independently re-derive the result before it
 * is trusted — the agents themselves are not claimed to re-derive anything.
 */
type MatrixRow = {
  domain: string;
  icon: typeof Cpu;
  arktos: string;
  guardian: string;
  outcome: string;
};

const MATRIX: MatrixRow[] = [
  {
    domain: "AI workflow automation",
    icon: Workflow,
    arktos: "Model-agnostic agent framework; shipped a paid industrial AI quoting system as prime contractor.",
    guardian: "Verified-AI math gates re-derive agent output before anyone acts on it.",
    outcome: "Automation you can put in front of a regulator.",
  },
  {
    domain: "Offensive security & forensics",
    icon: Crosshair,
    arktos: "Founder-led pen-testing, red-team, CSIRT design, and court-qualified expert testimony.",
    guardian: "Every finding re-derived and gate-checked, then sealed with a tamper-evident receipt.",
    outcome: "Findings that hold up in court and in audit.",
  },
  {
    domain: "Defense & tactical systems",
    icon: Radio,
    arktos: "TRL 7 tactical mesh — radios, ATAK, and UAV reconnaissance integrated.",
    guardian: "Edge-decision gating in the VeriGate discipline, with a tamper-evident receipt.",
    outcome: "Edge autonomy that leaves proof behind.",
  },
  {
    domain: "Compliance & assurance",
    icon: Gauge,
    arktos: "VOSB GovCon posture with SBIR/STTR pathways.",
    guardian: "gpcybersecurity.com compliance posture and readiness ladders mapped to evidence.",
    outcome: "Federal-ready compliance backed by artifacts, not checklists.",
  },
];

/**
 * Forward-looking services. These describe proposed and in-development
 * offerings via the Guardian Posse's cybersecurity discipline at
 * gpcybersecurity.com — intended capability, not delivered, fielded
 * performance. Items marked "Available via Ark-Tos" reflect Chris Grauel's
 * verifiable career record.
 */
type ForwardService = {
  title: string;
  icon: typeof Cpu;
  status: "Proposed" | "In development" | "Available via Ark-Tos";
  desc: string;
};

const FORWARD_SERVICES: ForwardService[] = [
  {
    title: "Agentic threat monitoring",
    icon: Activity,
    status: "Proposed",
    desc: "The Guardian Posse's twelve specialized agents watching telemetry side by side — each alert cross-examined by peer agents and gate-checked before it escalates to a human.",
  },
  {
    title: "Continuous compliance posture",
    icon: Gauge,
    status: "In development",
    desc: "Live CMMC and NIST SP 800-171 readiness scoring through gpcybersecurity.com, mapped to evidence so a control is either proven or visibly open.",
  },
  {
    title: "Court-grade incident forensics",
    icon: ScrollText,
    status: "Available via Ark-Tos",
    desc: "Incident reconstruction and evidence handling led by a court-qualified expert, packaged to survive cross-examination.",
  },
  {
    title: "Verified red-team & assurance",
    icon: Eye,
    status: "Proposed",
    desc: "Offensive testing whose findings are re-derived and receipted, so a remediation claim is provable rather than asserted.",
  },
];

const STATUS_STYLE: Record<ForwardService["status"], string> = {
  "Proposed": "border-amber-400/30 bg-amber-400/10 text-amber-300",
  "In development": "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  "Available via Ark-Tos": "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
};

const TRUST_PILLARS = [
  {
    icon: FileBadge,
    title: "Verifiable record",
    body: "Every Ark-Tos claim traces to a résumé record, not a sales deck. Self-assessed proficiency is labeled as such.",
  },
  {
    icon: Shield,
    title: "Court-qualified",
    body: "Chris Grauel is a court-qualified cybersecurity expert — accepted by a court of law to give expert testimony.",
  },
  {
    icon: CheckCircle2,
    title: "Receipted verification",
    body: "Guardian Posse™ output passes through math gates that independently re-derive results and leave a tamper-evident receipt.",
  },
  {
    icon: Lock,
    title: "Confidentials withheld",
    body: "No figures, customers, or unreleased products from any confidential investor material are reproduced anywhere on this page.",
  },
];

/* ------------------------------------------------------------ animation --- */

const EASE = [0.16, 1, 0.3, 1] as const;

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

/* ------------------------------------------------------------- component -- */

export default function ArktosPartner() {
  const reduce = useReducedMotion();
  useEffect(() => {
    document.title = "Ark-Tos × Guardian Posse™ — Featured Partner";
  }, []);

  const reveal = {
    initial: reduce ? undefined : "hidden",
    whileInView: reduce ? undefined : "show",
    viewport: { once: true, margin: "-80px" },
  } as const;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-background/95">
      <SiteMeta
        title="Ark-Tos × Guardian Posse™ — Featured Partner"
        description="Ark-Tos is a featured partner in the Guardian Posse™ network — the KAIROS agentic AI architecture and AI workflow automation led by founder Chris Grauel, woven into the verified-AI math gates, threat intelligence, and gpcybersecurity.com defense work of James 'Kojie' Collins."
        canonical="https://kojie.works/partners/arktos"
      />

      {/* ============================================================ HERO */}
      <section className="relative overflow-hidden border-b border-border/50">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
        {/* moving grid backdrop */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            color: "var(--primary)",
            maskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
            WebkitMaskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
          }}
        />
        {!reduce && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-primary/20 to-transparent blur-2xl"
            animate={{ opacity: [0.25, 0.55, 0.25] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          />
        )}

        <motion.div
          variants={reduce ? undefined : stagger}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
          className="relative mx-auto max-w-5xl px-6 py-20 sm:py-28 text-center"
        >
          <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
            <ShieldCheck className="h-3.5 w-3.5" />
            Featured Partner
          </motion.div>
          <motion.img
            variants={fadeUp}
            src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
            alt="Guardian Posse"
            className="mx-auto mb-6 h-24 w-24 object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.25)]"
          />
          <motion.h1 variants={fadeUp} className="text-4xl sm:text-6xl font-bold tracking-tight text-foreground">
            Ark-Tos <span className="text-border">×</span>{" "}
            <span className="whitespace-nowrap">
              Guardian Posse<span className="text-primary">™</span>
            </span>
          </motion.h1>
          <motion.p variants={fadeUp} className="mt-5 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Two builders, two disciplines, one standard. <span className="text-foreground font-medium">James &ldquo;Kojie&rdquo; Collins</span> brings
            threat intelligence, defense technology, gpcybersecurity.com, and the verified-AI math gates; <span className="text-foreground font-medium">Chris Grauel</span> brings
            AI workflow automation and the <span className="text-primary font-medium">KAIROS</span> agentic
            architecture. This page shows how they weave together — and where they&rsquo;re headed next.
          </motion.p>

          <motion.div variants={fadeUp} className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#matrix"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              data-testid="link-matrix-anchor"
            >
              See the capability matrix
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#forward"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              data-testid="link-forward-anchor"
            >
              Forward cybersecurity services
            </a>
            <a
              href={ARKTOS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
              data-testid="link-arktos-external"
            >
              Visit ark-tos.com
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </motion.div>
        </motion.div>
      </section>

      {/* ====================================================== THE MATRIX */}
      <section id="matrix" className="relative border-b border-border/50 overflow-hidden">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <motion.div variants={fadeUp} {...reveal} className="text-center mb-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-4">
              <Network className="h-3.5 w-3.5" />
              <span>Where Ark-Tos meets Guardian Posse™</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold text-foreground">
              The capability matrix
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              Ark-Tos brings the field record. Guardian Posse™ brings the layer that
              re-derives, gates, and receipts it. Read each row left to right.
            </p>
          </motion.div>

          {/* column legend */}
          <motion.div
            variants={fadeUp}
            {...reveal}
            className="mt-10 hidden md:grid grid-cols-12 gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground/70 px-2"
          >
            <div className="col-span-5 flex items-center gap-2"><Crosshair className="h-3.5 w-3.5 text-red-400" /> Ark-Tos brings</div>
            <div className="col-span-2 text-center">verified by</div>
            <div className="col-span-5 flex items-center gap-2 justify-end"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Guardian Posse™</div>
          </motion.div>

          <motion.div variants={stagger} {...reveal} className="mt-4 space-y-4">
            {MATRIX.map((row) => {
              const Icon = row.icon;
              return (
                <motion.div
                  key={row.domain}
                  variants={fadeUp}
                  className="group rounded-2xl border border-border bg-card/40 backdrop-blur p-5 sm:p-6 transition-colors hover:border-primary/50"
                  data-testid={`matrix-row-${row.domain.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                >
                  <div className="flex items-center gap-2.5 mb-4">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-foreground/5 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-semibold text-foreground">{row.domain}</span>
                  </div>

                  <div className="grid md:grid-cols-12 gap-4 items-center">
                    {/* Ark-Tos */}
                    <div className="md:col-span-5 rounded-xl border border-red-400/20 bg-red-400/[0.04] p-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">{row.arktos}</p>
                    </div>

                    {/* animated connector */}
                    <div className="md:col-span-2 flex md:flex-col items-center justify-center gap-2 py-1">
                      <div className="relative h-px md:h-px w-full overflow-hidden rounded-full bg-gradient-to-r from-red-400/40 via-primary to-primary/40">
                        {!reduce && (
                          <motion.span
                            className="absolute top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-primary shadow-[0_0_10px_2px] shadow-primary/60"
                            animate={{ left: ["-5%", "105%"] }}
                            transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
                          />
                        )}
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-primary md:rotate-90" />
                    </div>

                    {/* Guardian Posse */}
                    <div className="md:col-span-5 rounded-xl border border-primary/20 bg-primary/[0.05] p-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">{row.guardian}</p>
                    </div>
                  </div>

                  {/* outcome */}
                  <div className="mt-4 flex items-start gap-2 rounded-xl bg-foreground/[0.03] border border-border/60 px-4 py-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <p className="text-sm text-foreground font-medium">{row.outcome}</p>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* ============================================ DEMONSTRATED CAPABILITIES */}
      <section className="mx-auto max-w-5xl px-6 py-20">
        <motion.div variants={fadeUp} {...reveal} className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
            Demonstrated capabilities
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            What Ark-Tos brings to the partnership — grounded in a verifiable
            career record, not a sales pitch.
          </p>
        </motion.div>

        <motion.div variants={stagger} {...reveal} className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <motion.div
                variants={fadeUp}
                key={cap.title}
                className="rounded-xl border border-border bg-card/50 backdrop-blur p-7 transition-all hover:border-primary/40 hover:-translate-y-0.5"
                data-testid={`arktos-capability-${cap.title.toLowerCase().replace(/[^a-z]+/g, "-")}`}
              >
                <div className={`inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 ${cap.accent}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-foreground">
                  {cap.title}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {cap.points.map((p) => (
                    <li key={p} className="flex gap-2.5 text-sm text-muted-foreground leading-relaxed">
                      <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${cap.accent} bg-current`} />
                      {p}
                    </li>
                  ))}
                </ul>
              </motion.div>
            );
          })}
        </motion.div>

        <p className="mt-8 text-center text-xs text-muted-foreground max-w-3xl mx-auto leading-relaxed">
          Capabilities reflect Chris Grauel&rsquo;s résumé record; proficiency is a
          self-assessment, not a third-party certification. Client names and
          engagement specifics are withheld by request. No figures, customers, or
          unreleased products from any confidential investor material are
          reproduced here.
        </p>
      </section>

      {/* ============================================== KAIROS SPOTLIGHT */}
      <section className="relative border-y border-border/50 bg-background/60 overflow-hidden">
        {!reduce && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute -right-24 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl"
            animate={{ scale: [1, 1.15, 1], opacity: [0.4, 0.7, 0.4] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
        <div className="relative mx-auto max-w-5xl px-6 py-20">
          <motion.div variants={fadeUp} {...reveal} className="grid md:grid-cols-[auto_1fr] gap-6 items-start">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 border border-primary/30 text-primary">
              <Bot className="h-7 w-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-3">
                <Network className="h-3.5 w-3.5" />
                <span>Hermes agentic AI architecture</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
                KAIROS — Ark-Tos&rsquo;s agentic AI software
              </h2>
              <p className="mt-3 text-muted-foreground leading-relaxed max-w-3xl">
                Built by Ark-Tos founder <span className="text-foreground font-medium">Chris Grauel</span>, KAIROS
                is an agentic AI software system for the manufacturing and
                industrial-automation discipline — not a team of twelve agents. That
                twelve-agent system is the Guardian Posse, the partnered cybersecurity
                software at gpcybersecurity.com; the two stay separate, and KAIROS does
                not mirror its cybersecurity work. Whatever the software produces is not
                trusted on its own.
                <span className="text-foreground font-medium"> Every result passes through James &ldquo;Kojie&rdquo; Collins&rsquo;
                verified-AI math gates at Guardian Posse, where an independent layer
                re-derives it before it ships.</span> The software moves fast; the gates make it accountable.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {["Drafts", "Peer cross-examination", "Gate-checked", "Tamper-evident receipt"].map((t) => (
                  <span key={t} className="text-xs px-2.5 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/60">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ============================================ FORWARD SERVICES */}
      <section id="forward" className="mx-auto max-w-6xl px-6 py-20">
        <motion.div variants={fadeUp} {...reveal} className="text-center mb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-4">
            <Activity className="h-3.5 w-3.5" />
            <span>Where this is headed</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-semibold text-foreground">
            Forward cybersecurity services
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            Services we are building toward through the Guardian Posse&rsquo;s cybersecurity discipline at{" "}
            <a href={GP_CYBER_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">gpcybersecurity.com</a>. Each card states its honest stage.
          </p>
        </motion.div>

        <motion.div variants={stagger} {...reveal} className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
          {FORWARD_SERVICES.map((s) => {
            const Icon = s.icon;
            return (
              <motion.div
                variants={fadeUp}
                key={s.title}
                className="group relative rounded-2xl border border-border bg-card/40 backdrop-blur p-7 transition-all hover:border-primary/50 hover:-translate-y-0.5"
                data-testid={`forward-service-${s.title.toLowerCase().replace(/[^a-z]+/g, "-")}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="inline-flex items-center justify-center h-12 w-12 rounded-lg bg-foreground/5 text-primary">
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className={`text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border ${STATUS_STYLE[s.status]}`}>
                    {s.status}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </motion.div>
            );
          })}
        </motion.div>

        <p className="mt-8 text-center text-xs text-muted-foreground max-w-3xl mx-auto leading-relaxed">
          Forward-looking services describe proposed and in-development offerings via
          the Guardian Posse&rsquo;s cybersecurity discipline at gpcybersecurity.com. They state intended
          capability, not delivered, fielded performance. Items marked
          &ldquo;Available via Ark-Tos&rdquo; reflect Chris Grauel&rsquo;s verifiable
          career record.
        </p>
      </section>

      {/* ============================================ TRUST BAND */}
      <section className="border-y border-border/50 bg-background/50">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <motion.div variants={fadeUp} {...reveal} className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
              Why this partnership holds up
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              Character is easy to claim and hard to prove. Here is what makes
              these claims checkable.
            </p>
          </motion.div>
          <motion.div variants={stagger} {...reveal} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {TRUST_PILLARS.map((p) => {
              const Icon = p.icon;
              return (
                <motion.div
                  variants={fadeUp}
                  key={p.title}
                  className="rounded-xl border border-border bg-card/50 p-6"
                  data-testid={`trust-pillar-${p.title.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                >
                  <Icon className="h-6 w-6 text-primary" />
                  <h3 className="mt-4 text-base font-semibold text-foreground">{p.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{p.body}</p>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* ============================================ PRINCIPALS */}
      <section className="bg-background/50">
        <div className="mx-auto max-w-5xl px-6 py-20">
          <motion.div variants={fadeUp} {...reveal} className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
              The people behind it
            </h2>
          </motion.div>
          <motion.div variants={stagger} {...reveal} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <motion.a
              variants={fadeUp}
              href="/atombeam-grid/team"
              className="group rounded-xl border border-border bg-card/50 p-7 transition-all hover:border-primary hover:-translate-y-0.5"
              data-testid="link-principal-grauel"
            >
              <p className="text-xs font-mono uppercase tracking-widest text-primary">Ark-Tos</p>
              <h3 className="mt-2 text-xl font-semibold text-foreground">Chris Grauel</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Founder &amp; CEO, Ark-Tos · Architect of the KAIROS agentic AI system.
                Veteran-owned founder spanning the KAIROS Hermes agentic architecture, AI
                workflow automation, offensive security and forensics, and tactical defense
                systems. A court-qualified cybersecurity expert — accepted by a court of
                law to provide expert testimony.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                View full capability matrix
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </motion.a>
            <motion.a
              variants={fadeUp}
              href="/about"
              className="group rounded-xl border border-border bg-card/50 p-7 transition-all hover:border-primary hover:-translate-y-0.5"
              data-testid="link-principal-collins"
            >
              <p className="text-xs font-mono uppercase tracking-widest text-primary">Guardian Posse™</p>
              <h3 className="mt-2 text-xl font-semibold text-foreground">James &ldquo;Kojie&rdquo; Collins</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Founder of Verified AI Systems and Guardian Posse, LLC. Built the
                multi-agent verification engine behind Guardian QS, Kojie Tools, and
                AutoSpec — the math gates that come before any product — and operates
                gpcybersecurity.com, bringing defense technology and active threat
                intelligence to the partnership.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                Read the origin story
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </motion.a>
          </motion.div>
        </div>
      </section>

      {/* ============================================ CTA / FOOTER */}
      <section className="border-t border-border/50">
        <div className="mx-auto max-w-5xl px-6 py-14 text-center">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={ARKTOS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              data-testid="link-arktos-external-footer"
            >
              <ExternalLink className="h-4 w-4" />
              Explore Ark-Tos
            </a>
            <a
              href={GP_CYBER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              data-testid="link-gpcyber-footer"
            >
              gpcybersecurity.com
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <a
              href={CAMPFIRE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
              data-testid="link-campfire-footer"
            >
              Read the Campfire Tales
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
          <div className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Shield className="h-4 w-4 text-primary" />
            <span>
              Guardian Posse, LLC · Russellville, AR ·{" "}
              <a href="/" className="text-foreground hover:text-primary">Back to hub</a>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
