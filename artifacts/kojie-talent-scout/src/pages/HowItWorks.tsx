import type { ReactElement } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { KojieLogo } from "@/components/Logo";
import SiteMeta from "@/components/SiteMeta";
import { ArrowRight, Shield } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
//  HowItWorks — a dedicated, step-by-step onboarding page.
//
//  Two honest tracks: the recruiter workspace (admin-gated during early
//  access) and the open candidate flow. Each step carries a hand-drawn
//  line illustration, the real route it maps to, and — where automation is
//  still being built — an explicit "In build" status, matching the
//  strict-honesty posture used across the rest of the site.
// ─────────────────────────────────────────────────────────────────────────────

const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.55, ease: "easeOut" },
} as const;

type Tone = "primary" | "gold" | "violet";

const TONE: Record<Tone, { ring: string; text: string; border: string }> = {
  primary: { ring: "bg-primary/10", text: "text-primary", border: "border-primary/30" },
  gold: { ring: "bg-gold/10", text: "gold-text", border: "border-gold/30" },
  violet: { ring: "bg-violet/10", text: "violet-text", border: "border-violet/30" },
};

// ── Line drawings (one per step) ────────────────────────────────────────────
const svgProps = {
  viewBox: "0 0 64 64",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "w-16 h-16",
};

const DrawSignIn = () => (
  <svg {...svgProps} aria-hidden="true">
    <rect x="8" y="16" width="48" height="32" rx="4" />
    <path d="M10 19 32 34 54 19" />
    <circle cx="24" cy="44" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="32" cy="44" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="40" cy="44" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);

const DrawScorecard = () => (
  <svg {...svgProps} aria-hidden="true">
    <path d="M12 42 A20 20 0 0 1 52 42" />
    <line x1="12" y1="46" x2="52" y2="46" />
    <path d="M32 42 45 27" />
    <circle cx="32" cy="42" r="3" fill="currentColor" stroke="none" />
    <text x="32" y="60" textAnchor="middle" fontSize="9" fontFamily="monospace" fill="currentColor" stroke="none">W=A/B</text>
  </svg>
);

const DrawScout = () => (
  <svg {...svgProps} aria-hidden="true">
    <circle cx="32" cy="32" r="20" />
    <circle cx="32" cy="32" r="11" />
    <line x1="32" y1="6" x2="32" y2="13" />
    <line x1="32" y1="51" x2="32" y2="58" />
    <line x1="6" y1="32" x2="13" y2="32" />
    <line x1="51" y1="32" x2="58" y2="32" />
    <circle cx="39" cy="26" r="3" fill="currentColor" stroke="none" />
  </svg>
);

const DrawFinder = () => (
  <svg {...svgProps} aria-hidden="true">
    <rect x="10" y="13" width="32" height="22" rx="3" />
    <line x1="15" y1="20" x2="37" y2="20" />
    <line x1="15" y1="26" x2="31" y2="26" />
    <circle cx="38" cy="40" r="10" />
    <line x1="45" y1="47" x2="54" y2="56" />
  </svg>
);

const DrawPipeline = () => (
  <svg {...svgProps} aria-hidden="true">
    <rect x="8" y="12" width="14" height="40" rx="2" />
    <rect x="25" y="12" width="14" height="40" rx="2" />
    <rect x="42" y="12" width="14" height="40" rx="2" />
    <line x1="11" y1="20" x2="19" y2="20" />
    <line x1="28" y1="20" x2="36" y2="20" />
    <line x1="45" y1="20" x2="53" y2="20" />
    <line x1="11" y1="28" x2="19" y2="28" />
    <line x1="28" y1="28" x2="36" y2="28" />
  </svg>
);

const DrawLearning = () => (
  <svg {...svgProps} aria-hidden="true">
    <path d="M46 20 A17 17 0 1 0 49 37" />
    <path d="M45 13 46.5 21 38.5 22" />
    <circle cx="32" cy="33" r="8" />
    <line x1="28" y1="33" x2="36" y2="33" />
    <line x1="32" y1="29" x2="32" y2="37" />
  </svg>
);

const DrawUpload = () => (
  <svg {...svgProps} aria-hidden="true">
    <path d="M18 8 H38 L46 16 V56 H18 Z" />
    <path d="M38 8 V16 H46" />
    <path d="M32 48 V32" />
    <path d="M26 38 32 32 38 38" />
  </svg>
);

const DrawMatch = () => (
  <svg {...svgProps} aria-hidden="true">
    <circle cx="29" cy="33" r="18" />
    <circle cx="29" cy="33" r="10" />
    <circle cx="29" cy="33" r="3" fill="currentColor" stroke="none" />
    <circle cx="48" cy="16" r="8" />
    <path d="M44.5 16 47.5 19 51.5 14" />
  </svg>
);

const DrawBoard = () => (
  <svg {...svgProps} aria-hidden="true">
    <rect x="9" y="13" width="46" height="38" rx="3" />
    <circle cx="17" cy="23" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="17" cy="32" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="17" cy="41" r="1.6" fill="currentColor" stroke="none" />
    <line x1="24" y1="23" x2="48" y2="23" />
    <line x1="24" y1="32" x2="48" y2="32" />
    <line x1="24" y1="41" x2="40" y2="41" />
  </svg>
);

const DrawApply = () => (
  <svg {...svgProps} aria-hidden="true">
    <path d="M56 8 8 24 30 34 40 56 56 8 Z" />
    <path d="M56 8 30 34" />
  </svg>
);

type Step = {
  n: string;
  title: string;
  body: string;
  href: string;
  cta: string;
  tone: Tone;
  status?: "Live" | "In build";
  draw: () => ReactElement;
};

// ── Track A — recruiter workspace (admin-gated during early access) ──────────
const RECRUITER_STEPS: Step[] = [
  {
    n: "01",
    title: "Sign in",
    body:
      "Talent Scout uses passwordless sign-in: enter your work email and we send a one-time code — no password to manage. The workspace is admin-gated during early access, so you'll need an invited address to reach the dashboard.",
    href: "/auth",
    cta: "Sign in",
    tone: "primary",
    status: "Live",
    draw: DrawSignIn,
  },
  {
    n: "02",
    title: "Open your Scorecard",
    body:
      "Your home base is the Scorecard. Everything is measured against Gilbert's worthy-performance ratio — W = A / B, accomplishments produced over the cost of producing them — so you're steering outcomes, not activity counts.",
    href: "/app/scorecard",
    cta: "Open Scorecard",
    tone: "gold",
    status: "Live",
    draw: DrawScorecard,
  },
  {
    n: "03",
    title: "Pick a Scout by vertical",
    body:
      "Scouts are organized by profession — nuclear D&D, reactor engineering, ICS cybersecurity, and medical — over one shared typed model. Choose the Scout for the role you're filling and it comes tuned to that vertical's terminology out of the box.",
    href: "/app/scouts",
    cta: "Browse Scouts",
    tone: "primary",
    status: "Live",
    draw: DrawScout,
  },
  {
    n: "04",
    title: "Find verified contacts",
    body:
      "Lead Finder enriches prospects through Apollo and Hunter and scores each one by email confidence — the accomplishment is a contact you can write to today, not a query that found them. Scheduled background sourcing is still in build.",
    href: "/app/finder",
    cta: "Open Lead Finder",
    tone: "violet",
    status: "Live",
    draw: DrawFinder,
  },
  {
    n: "05",
    title: "Stage candidates in your Pipeline",
    body:
      "Move people through clear stages and keep their résumés in the Vault. Each staged candidate is a durable noun on your ledger — visible, named, and the same for the next recruiter who opens the file.",
    href: "/app/pipeline",
    cta: "Open Pipeline",
    tone: "primary",
    status: "Live",
    draw: DrawPipeline,
  },
  {
    n: "06",
    title: "Teach the agent",
    body:
      "Every accept or reject in Learning becomes a numbered weight that survives the session and steers the next batch — your taste, written down. When a candidate replies, the agent drafts a suggested response you can edit and send straight from the Inbox — threaded into the same Gmail conversation. Nothing leaves without your click.",
    href: "/app/feedback",
    cta: "Open Learning",
    tone: "violet",
    status: "Live",
    draw: DrawLearning,
  },
];

// ── Track B — candidate flow (open, no sign-in required) ─────────────────────
const CANDIDATE_STEPS: Step[] = [
  {
    n: "01",
    title: "Upload your résumé",
    body:
      "Start at Match and drop in a PDF or DOCX. Talent Scout parses your skills and title automatically — no account or form-filling required to see where you stand.",
    href: "/match",
    cta: "Upload résumé",
    tone: "primary",
    status: "Live",
    draw: DrawUpload,
  },
  {
    n: "02",
    title: "See your matches",
    body:
      "Your résumé is scored against our AI Scouts and public job boards, returning a W-score fit estimate per role so the strongest matches rise to the top — and you can see why.",
    href: "/match",
    cta: "See matches",
    tone: "gold",
    status: "Live",
    draw: DrawMatch,
  },
  {
    n: "03",
    title: "Browse the job board",
    body:
      "The board aggregates live roles from Greenhouse, Lever, Workable, SmartRecruiters and Ashby, plus featured partner employers like Brown Federal Services and Next Logical Step. Filter by vertical to focus on your field.",
    href: "/jobs",
    cta: "Open job board",
    tone: "primary",
    status: "Live",
    draw: DrawBoard,
  },
  {
    n: "04",
    title: "Apply",
    body:
      "Submit on any role and your résumé goes straight to the recruiter — one click, no portal gymnastics. You stay in control of which roles you reach out to.",
    href: "/jobs",
    cta: "Apply now",
    tone: "violet",
    status: "Live",
    draw: DrawApply,
  },
];

function StatusChip({ status }: { status: Step["status"] }) {
  if (!status) return null;
  const live = status === "Live";
  return (
    <span
      className={
        "inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.16em] px-2 py-0.5 rounded-full border " +
        (live
          ? "border-primary/40 bg-primary/10 text-primary"
          : "border-gold/40 bg-gold/10 gold-text")
      }
    >
      <span className={"w-1.5 h-1.5 rounded-full " + (live ? "bg-primary" : "bg-gold")} />
      {status}
    </span>
  );
}

function StepCard({ step, i }: { step: Step; i: number }) {
  const t = TONE[step.tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.55, delay: (i % 3) * 0.1, ease: "easeOut" }}
      className="glass-panel rounded-xl border border-border p-7 flex flex-col transition-shadow hover:shadow-[0_20px_60px_-20px_rgba(46,157,131,0.25)]"
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className={`rounded-2xl ${t.ring} ${t.text} p-3`}>
          <step.draw />
        </div>
        <span className="font-display text-4xl font-bold text-muted-foreground/30 leading-none">
          {step.n}
        </span>
      </div>
      <div className="flex items-center gap-2.5 mb-3 flex-wrap">
        <h3 className="text-xl font-display font-bold">{step.title}</h3>
        <StatusChip status={step.status} />
      </div>
      <p className="text-muted-foreground font-sans leading-relaxed mb-6 flex-1">
        {step.body}
      </p>
      <Link
        href={step.href}
        className={`inline-flex items-center gap-1.5 text-sm font-medium ${t.text} hover:opacity-80 transition-opacity group w-fit`}
      >
        {step.cta}
        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </motion.div>
  );
}

export default function HowItWorks() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <SiteMeta
        title="How Talent Scout Works — Step-by-Step Onboarding"
        description="A step-by-step guide to Kojie Talent Scout: how recruiters work the AI Scout workspace (sign in, Scorecard, Scouts, Lead Finder, Pipeline, Learning) and how candidates get matched, browse the job board, and apply."
        path="/how-it-works"
      />

      {/* Nav */}
      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/">
            <KojieLogo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/compliance-and-cleared-hiring"
              className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-gold/85 hover:text-gold transition-colors"
              title="CMMC compliance + cleared hiring on one MSA"
            >
              <Shield className="w-3 h-3" />
              Bundle · CMMC + Hiring
            </Link>
            <Link href="/auth" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Sign in
            </Link>
            <Link href="/auth">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-16">
        {/* Hero */}
        <section className="relative px-6 py-20 md:py-24 overflow-hidden">
          <div
            className="absolute inset-0 -z-10 opacity-[0.06]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(46,157,131,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(46,157,131,.5) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
              maskImage: "radial-gradient(ellipse at 50% 0%, black 30%, transparent 75%)",
            }}
          />
          <motion.div {...reveal} className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-sm font-medium mb-7">
              New here? Start in two minutes
            </div>
            <h1 className="text-4xl md:text-6xl font-display font-bold mb-6 leading-[1.05]">
              How Talent Scout{" "}
              <span className="gold-text italic">works</span>
            </h1>
            <p className="text-lg text-muted-foreground leading-relaxed">
              Two paths, one engine. Recruiters run an AI Scout workspace that turns
              activity into measured accomplishments; candidates upload a résumé and get
              matched to real, live roles. Follow the steps below — each links straight to
              where you'd do it.
            </p>
          </motion.div>
        </section>

        {/* Track A — Recruiters */}
        <section className="px-6 pb-8">
          <div className="max-w-7xl mx-auto">
            <motion.div {...reveal} className="mb-10">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-2">
                Track A · For recruiters
              </div>
              <h2 className="text-2xl md:text-4xl font-display font-bold">
                Your workspace in six steps
              </h2>
              <p className="text-muted-foreground mt-3 max-w-2xl">
                The dashboard is admin-gated during early access. Once you're signed in,
                this is the loop you'll run every day.
              </p>
            </motion.div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-7">
              {RECRUITER_STEPS.map((s, i) => (
                <StepCard key={s.n} step={s} i={i} />
              ))}
            </div>
          </div>
        </section>

        {/* Track B — Candidates */}
        <section className="px-6 py-16">
          <div className="max-w-7xl mx-auto">
            <motion.div {...reveal} className="mb-10">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] gold-text mb-2">
                Track B · For candidates
              </div>
              <h2 className="text-2xl md:text-4xl font-display font-bold">
                Get matched in four steps
              </h2>
              <p className="text-muted-foreground mt-3 max-w-2xl">
                No account required. Bring a résumé and you'll see real, live openings
                ranked by fit.
              </p>
            </motion.div>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-7">
              {CANDIDATE_STEPS.map((s, i) => (
                <StepCard key={s.n} step={s} i={i} />
              ))}
            </div>
          </div>
        </section>

        {/* Honesty note + CTA */}
        <section className="px-6 pb-24">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-sm text-muted-foreground font-mono mb-8">
              Status badges reflect early access. Where automation is still being built we
              label it <span className="gold-text">In build</span> — what you see in the
              app today is what actually runs.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4">
              <Link href="/auth">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 text-base px-8 h-14 w-full sm:w-auto group">
                  Get Started
                  <ArrowRight className="ml-2 w-5 h-5 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
              <Link href="/jobs">
                <Button size="lg" variant="outline" className="text-base px-8 h-14 bg-card w-full sm:w-auto">
                  Browse the job board
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
