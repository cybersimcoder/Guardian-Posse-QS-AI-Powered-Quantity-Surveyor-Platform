import { useEffect } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import {
  Building2, ArrowRight, ArrowUpRight, Mail, CheckCircle2, Briefcase,
  LineChart, Users, ClipboardList, ShieldCheck,
} from "lucide-react";

const APPLY_EMAIL = "racollins@nls.solutions";

/* ---------------------------------------------------------------- data --- */

type Role = {
  id: string;
  title: string;
  type: string;
  level: string;
  icon: typeof LineChart;
  summary: string;
  responsibilities: string[];
  required: string[];
  preferred: string[];
  subject: string;
};

/**
 * Postings supplied by Next Logical Solutions (NLS) for surfacing on the Guardian
 * Posse™ partner network. NLS is a separate company; applications go directly
 * to NLS at racollins@nls.solutions. Content paraphrases NLS's own job
 * descriptions — no compensation figures are invented.
 */
const ROLES: Role[] = [
  {
    id: "cost-control-engineer",
    title: "Cost Control Engineer",
    type: "Full-Time · Construction Project Controls",
    level: "2–5 years",
    icon: LineChart,
    summary:
      "Monitor, analyze, and report project costs across the full construction lifecycle — keeping cost data accurate, timely, and actionable so leadership can keep projects on budget.",
    responsibilities: [
      "Establish and maintain cost baselines, budgets, and work breakdown structures (WBS) aligned to contract scope.",
      "Track committed costs — subcontracts, purchase orders, and change orders — and run weekly/monthly cost reporting (budget-vs-actual, cost-at-completion, variance).",
      "Integrate cost and schedule data with schedulers (earned value management / EVM).",
      "Validate contractor and vendor invoices against approved budgets and progress.",
      "Support change management (PCOs, CCOs, owner directives) and prepare owner, lender, and internal cost reports.",
    ],
    required: [
      "Bachelor's in Construction Management, Engineering, Business, or related field.",
      "2–5 years in cost engineering or project controls on construction / capital projects.",
      "Proficiency in Procore, Primavera P6, and/or advanced Microsoft Excel.",
      "Working knowledge of earned value management (EVM).",
    ],
    preferred: [
      "Data center, industrial, or mission-critical construction experience.",
      "Familiarity with NEC, AIA, or EJCDC contract structures.",
      "AACE International certification (CCP, PSP, or progress toward).",
      "Power BI or similar data visualization tools.",
    ],
    subject: "Cost Control Engineer – [Your Name]",
  },
  {
    id: "cost-control-manager",
    title: "Cost Control Manager",
    type: "Full-Time · Construction Project Controls",
    level: "7+ years · Leadership",
    icon: Users,
    summary:
      "Lead the cost management function across a portfolio of active construction projects — setting the standards, systems, and processes that deliver projects on budget, and developing a high-performing team of cost engineers.",
    responsibilities: [
      "Lead, mentor, and develop a team of Cost Control Engineers and Analysts across concurrent projects.",
      "Define company-wide cost control standards, templates, and workflows; coordinate integrated project controls with scheduling and field ops.",
      "Oversee budgets, baselines, and forecasts; review and approve monthly cost reports, cost-at-completion forecasts, and owner billing.",
      "Drive EVM implementation across the portfolio and manage the change order log to timely resolution.",
      "Present executive-level financial summaries to ownership and lenders; own Procore / P6 configuration, data integrity, dashboards, and KPIs.",
    ],
    required: [
      "Bachelor's in Construction Management, Civil Engineering, Accounting, or related field.",
      "7+ years in cost control / project controls, including 2+ years in a supervisory or lead role.",
      "Advanced proficiency in Procore, Primavera P6, and Microsoft Excel.",
      "Demonstrated experience managing cost on projects valued at $50M or greater.",
    ],
    preferred: [
      "Data center, healthcare, or complex industrial construction.",
      "AACE International certification (CCP, CEP, or EVP).",
      "Experience standing up a cost control function from the ground up.",
      "PMP credential; Power BI / Tableau analytics.",
    ],
    subject: "Cost Control Manager – [Your Name]",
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
  show: { transition: { staggerChildren: 0.1 } },
};

function applyHref(subject: string) {
  return `mailto:${APPLY_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

/* ------------------------------------------------------------- component -- */

export default function NLSPartner() {
  const reduce = useReducedMotion();
  useEffect(() => {
    document.title = "Next Logical Solutions × Guardian Posse™ — Careers";
  }, []);

  const reveal = {
    initial: reduce ? undefined : "hidden",
    whileInView: reduce ? undefined : "show",
    viewport: { once: true, margin: "-80px" },
  } as const;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-background/95">
      <SiteMeta
        title="Next Logical Solutions × Guardian Posse™ — Careers"
        description="Next Logical Solutions (NLS) is a partner in the Guardian Posse™ network. Open construction project-controls roles: Cost Control Engineer and Cost Control Manager. Apply directly to NLS."
        canonical="https://kojie.works/partners/nls"
      />

      {/* ============================================================ HERO */}
      <section className="relative overflow-hidden border-b border-border/50">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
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
        <motion.div
          variants={reduce ? undefined : stagger}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
          className="relative mx-auto max-w-5xl px-6 py-20 sm:py-24 text-center"
        >
          <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
            <Building2 className="h-3.5 w-3.5" />
            Partner · Now Hiring
          </motion.div>
          <motion.h1 variants={fadeUp} className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
            Next Logical Solutions <span className="text-border">×</span>{" "}
            <span className="whitespace-nowrap">Guardian Posse<span className="text-primary">™</span></span>
          </motion.h1>
          <motion.p variants={fadeUp} className="mt-4 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            NLS builds the cost-control backbone behind data center, healthcare, and
            mission-critical construction — a discipline of integrity, precision, and
            continuous improvement. Two project-controls roles are open now, and you
            apply <span className="text-foreground font-medium">directly to NLS</span>.
          </motion.p>
          <motion.div variants={fadeUp} className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#roles"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              data-testid="link-nls-roles-anchor"
            >
              View open roles
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href={applyHref("Cost Control – [Your Name]")}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              data-testid="link-nls-apply-hero"
            >
              <Mail className="h-4 w-4" />
              {APPLY_EMAIL}
            </a>
          </motion.div>
        </motion.div>
      </section>

      {/* ============================================ ABOUT / WHY */}
      <section className="mx-auto max-w-5xl px-6 py-16">
        <motion.div variants={stagger} {...reveal} className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { icon: Briefcase, title: "The portfolio", body: "Data center, healthcare, industrial, and commercial construction — capital projects where cost accuracy is the difference between profit and overrun." },
            { icon: ClipboardList, title: "The tooling", body: "Procore, Primavera P6, advanced Excel, and earned value management — with Power BI / Tableau for real-time financial visibility." },
            { icon: ShieldCheck, title: "The culture", body: "Integrity, precision, and continuous improvement. Professional development, certification reimbursement, and mentorship are part of the deal." },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <motion.div variants={fadeUp} key={c.title} className="rounded-xl border border-border bg-card/50 p-6">
                <Icon className="h-6 w-6 text-primary" />
                <h3 className="mt-4 text-base font-semibold text-foreground">{c.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.body}</p>
              </motion.div>
            );
          })}
        </motion.div>
      </section>

      {/* ============================================ ROLES */}
      <section id="roles" className="border-t border-border/50">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <motion.div variants={fadeUp} {...reveal} className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">Open roles</h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              Two ways to join the NLS project-controls team. Apply directly — no portal,
              no middleman.
            </p>
          </motion.div>

          <motion.div variants={stagger} {...reveal} className="space-y-8">
            {ROLES.map((role) => {
              const Icon = role.icon;
              return (
                <motion.div
                  variants={fadeUp}
                  key={role.id}
                  id={role.id}
                  className="rounded-2xl border border-border bg-card/40 backdrop-blur p-7 sm:p-8 transition-colors hover:border-primary/40"
                  data-testid={`nls-role-${role.id}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-primary">
                        <Icon className="h-6 w-6" />
                      </span>
                      <div>
                        <h3 className="text-xl font-semibold text-foreground">{role.title}</h3>
                        <p className="mt-1 text-sm text-primary font-medium">{role.type}</p>
                        <span className="mt-2 inline-block text-xs px-2 py-0.5 rounded-full bg-foreground/5 border border-border/60 text-muted-foreground">
                          {role.level}
                        </span>
                      </div>
                    </div>
                    <a
                      href={applyHref(role.subject)}
                      className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                      data-testid={`nls-apply-${role.id}`}
                    >
                      <Mail className="h-4 w-4" />
                      Apply
                    </a>
                  </div>

                  <p className="mt-5 text-sm text-muted-foreground leading-relaxed">{role.summary}</p>

                  <div className="mt-6 grid md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">What you&rsquo;ll do</p>
                      <ul className="space-y-2.5">
                        {role.responsibilities.map((r) => (
                          <li key={r} className="flex gap-2.5 text-sm text-muted-foreground leading-relaxed">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                            {r}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-6">
                      <div>
                        <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">What you bring</p>
                        <ul className="space-y-2">
                          {role.required.map((r) => (
                            <li key={r} className="flex gap-2.5 text-sm text-muted-foreground leading-relaxed">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                              {r}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">Bonus points</p>
                        <ul className="flex flex-wrap gap-2">
                          {role.preferred.map((p) => (
                            <li key={p} className="text-xs px-2.5 py-1 rounded-md bg-foreground/5 text-muted-foreground border border-border/50">
                              {p}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 rounded-xl bg-foreground/[0.03] border border-border/60 px-4 py-3 text-sm text-muted-foreground">
                    To apply, email your résumé and a brief cover letter to{" "}
                    <a href={applyHref(role.subject)} className="text-primary hover:underline">{APPLY_EMAIL}</a>{" "}
                    with the subject line &ldquo;{role.subject}&rdquo;.
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* ============================================ APPLY / FOOTER */}
      <section className="border-t border-border/50">
        <div className="mx-auto max-w-5xl px-6 py-14 text-center">
          <h2 className="text-xl font-semibold text-foreground">Ready to apply?</h2>
          <p className="mt-2 text-sm text-muted-foreground max-w-xl mx-auto">
            NLS is an equal opportunity employer. Applications go directly to Next
            Logical Step.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href={applyHref("Cost Control – [Your Name]")}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              data-testid="link-nls-apply-footer"
            >
              <Mail className="h-4 w-4" />
              Email {APPLY_EMAIL}
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
              data-testid="link-nls-hub"
            >
              Back to hub
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
          <p className="mt-8 text-xs text-muted-foreground">
            Next Logical Solutions is an independent partner company. Roles and content are
            provided by NLS; Guardian Posse™ surfaces this posting and does not manage
            NLS hiring.
          </p>
        </div>
      </section>
    </div>
  );
}
