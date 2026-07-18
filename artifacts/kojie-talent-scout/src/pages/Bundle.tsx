import { Link } from "wouter";
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Users,
  FileCheck2,
  Lock,
  Workflow,
  ExternalLink,
} from "lucide-react";
import { KojieLogo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import SiteMeta from "@/components/SiteMeta";
import { SdvosbBadge } from "@/components/SdvosbBadge";

const CANONICAL = "https://kojie.works/talent-scout/compliance-and-cleared-hiring";

const META_TITLE =
  "CMMC compliance + cleared hiring, bundled — Guardian Posse × Kojie Talent Scout";
const META_DESCRIPTION =
  "DoD subcontractors need two things at once: a deterministic CMMC posture and a clearable talent pipeline. Guardian Posse and Kojie Talent Scout share a buyer, a data spine, and a single scope of work. Audit-ready in 6 weeks. Cleared hires in 60 days.";

const BUYER_PAINS = [
  {
    title: "Two procurements, one buyer",
    body: "Your CISO and your director of recruiting are reporting to the same VP. They're both being asked the same question by the prime: “are you ready for CMMC L2 and do you have the cleared staff to execute?” Two POs, two onboarding flows, two vendors, two invoices — same conversation.",
  },
  {
    title: "Compliance evidence and hiring evidence don't talk",
    body: "Your GRC tool can't see who has a clearance. Your ATS can't see which controls a hire's access actually triggers. You glue the two together in a spreadsheet that nobody trusts at audit time.",
  },
  {
    title: "Clearance attrition kills your SPRS score",
    body: "Lose a cleared engineer, lose coverage on AC, IA, and PS controls overnight. Nobody tells your compliance dashboard. The gap shows up at the next assessment, not the next standup.",
  },
];

const COMPARISON = [
  {
    icon: ShieldCheck,
    name: "Guardian Posse",
    href: "https://gpcybersecurity.com",
    external: true,
    headline: "Provable CMMC, NIST, and HIPAA posture.",
    points: [
      "10-lens crosswalk auditor across NIST 800-171, CMMC, ISO 27001, SOC 2, HIPAA, PCI",
      "220 deterministic checks gated in CI on every commit",
      "SHA-256 deploy receipt your assessor can re-derive in 60 seconds",
      "5-vendor AI consensus on every control decision (reproducible audit log)",
      "Work-for-free CMMC guarantee on signed scope",
    ],
    cta: "See the math at gpcybersecurity.com",
  },
  {
    icon: Users,
    name: "Kojie Talent Scout",
    href: "/jobs",
    external: false,
    headline: "Cleared, nuclear-cleared, and ITAR-aware hiring.",
    points: [
      "Public job board surfaced from a moderated submission pipeline",
      "Recruiter inbox: every Apply-Now lands on the posting it came from — no email leakage",
      "Discipline ontology tuned for nuclear D&D, ICS/OT, reactor engineering, defense IT",
      "Clearance-aware scoring (Public Trust / Secret / TS / TS-SCI / DOE-Q)",
      "Same domain (kojie.works) as Guardian Posse — one vendor, one MSA, one invoice",
    ],
    cta: "Open the job board",
  },
];

const WHY_BUNDLE = [
  {
    icon: Workflow,
    title: "One scope, one procurement, one invoice",
    body: "Defense subs already hate getting two POs through their contracts office. The bundle is a single MSA — compliance posture and cleared pipeline on the same scope of work, billed monthly together.",
  },
  {
    icon: FileCheck2,
    title: "Hiring events feed compliance evidence",
    body: "When a cleared hire onboards, the access rights they're provisioned automatically map back to the NIST 800-171 controls they newly affect (AC-2, IA-5, PS-3, AT-2). Your SPRS score reflects reality, not last quarter's spreadsheet.",
  },
  {
    icon: Lock,
    title: "Attrition is detected at the control level, not the HR level",
    body: "When a cleared engineer leaves, Guardian Posse's heartbeat flags the affected controls within one boot cycle, and Talent Scout opens a replacement scout pre-filtered to the exact clearance + role spec they vacated. The gap closes inside one sprint, not one audit cycle.",
  },
];

const WORKED_EXAMPLE = {
  scenario:
    "Tier-2 DoD subcontractor, 45 staff, AR-local. Lockheed Camden prime contract conditional on CMMC L2 by Q3. Needs three cleared reactor engineers in 60 days to staff the work.",
  guardian: [
    "Week 1: scope signed under “work-for-free until you pass” guarantee",
    "Weeks 2–4: 12 AI specialists run against live telemetry; 220 checks gated; gap report shipped",
    "Weeks 5–6: POA&Ms auto-generated; C3PAO walkthrough on the 10-lens auditor",
    "Outcome: SPRS score delivered + assessor-ready evidence package",
  ],
  talentScout: [
    "Day 1: three Cleared Reactor Engineer scouts opened with discipline + clearance prefilters",
    "Days 7–21: public job board postings drive Apply-Now traffic; recruiter inbox surfaces qualified candidates per posting",
    "Days 21–45: 5-vendor AI consensus drafts interview packs; recruiter runs the loop",
    "Days 45–60: three signed offers; provisioning events pipe into Guardian Posse's evidence record",
  ],
};

const TARGET_BUYERS = [
  "DoD primes' tier-2 / tier-3 subcontractors",
  "Nuclear utility contractors (D&D, reactor ops, ISFSI work)",
  "ICS/OT integrators on regulated infrastructure",
  "ITAR-controlled manufacturing shops",
  "DoE site contractors (Pantex, Y-12, INL, Hanford)",
  "Cleared IT staffing shops needing both internal compliance and pipeline tooling",
];

export default function Bundle() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteMeta
        title={META_TITLE}
        description={META_DESCRIPTION}
        canonical={CANONICAL}
        keywords={[
          "CMMC compliance and cleared hiring",
          "NIST 800-171 with cleared recruiting",
          "DoD subcontractor compliance and staffing bundle",
          "Guardian Posse Kojie Talent Scout bundle",
          "cleared talent pipeline CMMC posture",
        ].join(", ")}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Kojie Talent Scout", item: "https://kojie.works/talent-scout/" },
              { "@type": "ListItem", position: 2, name: "Compliance + Cleared Hiring", item: CANONICAL },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "Service",
            name: "Compliance + Cleared Hiring bundle — Guardian Posse × Kojie Talent Scout",
            description: META_DESCRIPTION,
            provider: { "@type": "Organization", name: "Guardian Posse, LLC", url: "https://kojie.works/" },
            areaServed: "United States",
            serviceType: "Defense subcontractor compliance and cleared staffing bundle",
            url: CANONICAL,
          },
        ]}
      />

      <header className="fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/"><KojieLogo size="md" /></Link>
          <div className="flex items-center gap-4">
            <Link href="/jobs" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Job Board</Link>
            <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Guardian Posse
            </a>
            <Link href="/sign-in" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Sign in</Link>
            <Link href="/sign-in">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pt-16">
        {/* Hero */}
        <section className="relative py-16 md:py-24 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-medium uppercase tracking-wider mb-6">
              <span>Bundle · Compliance + Cleared Hiring</span>
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-display font-bold mb-5 leading-[1.1]">
              Your CMMC posture and your cleared talent pipeline.
              <br />
              <span className="text-primary">Same buyer. Same data spine. One scope.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-3xl leading-relaxed mb-8">
              Most defense subcontractors are paying two vendors to solve halves of the same problem: a GRC tool that doesn't know who has a clearance, and an ATS that doesn't know which controls a new hire triggers. <span className="text-foreground">Guardian Posse</span> and <span className="text-foreground">Kojie Talent Scout</span> are the same vendor, on one domain, with one MSA — audit-ready in 6 weeks, cleared hires in 60 days.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="mailto:kojie@kojie.works?subject=Bundle%20inquiry%20%E2%80%94%20Compliance%20%2B%20Cleared%20Hiring">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 group">
                  Start a bundle scope conversation
                  <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </a>
              <Link href="/jobs">
                <Button size="lg" variant="outline" className="bg-card">See the job board</Button>
              </Link>
              <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer">
                <Button size="lg" variant="outline" className="bg-card">
                  See the compliance side
                  <ExternalLink className="ml-2 w-4 h-4" />
                </Button>
              </a>
            </div>
          </div>
        </section>

        {/* Buyer pains */}
        <section className="px-6 pb-12">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">Why this is one problem, not two.</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {BUYER_PAINS.map((p) => (
                <div key={p.title} className="bg-card border border-border rounded-xl p-6">
                  <h3 className="text-base font-semibold mb-2">{p.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{p.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Two products */}
        <section className="px-6 pb-12">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">Two products, one MSA.</h2>
            <div className="grid md:grid-cols-2 gap-6">
              {COMPARISON.map((c) => {
                const Icon = c.icon;
                return (
                  <div key={c.name} className="bg-card border border-border rounded-xl p-6 flex flex-col">
                    <div className="flex items-center gap-2 mb-3 text-primary">
                      <Icon className="w-4 h-4" />
                      <span className="text-xs font-mono uppercase tracking-wider">{c.name}</span>
                    </div>
                    <h3 className="text-xl font-semibold mb-4">{c.headline}</h3>
                    <ul className="space-y-2 mb-6 flex-1">
                      {c.points.map((pt) => (
                        <li key={pt} className="flex gap-2 text-sm text-foreground/90 leading-6">
                          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                    {c.external ? (
                      <a href={c.href} target="_blank" rel="noopener noreferrer" className="self-start">
                        <Button variant="outline" className="bg-card">
                          {c.cta}
                          <ExternalLink className="ml-2 w-4 h-4" />
                        </Button>
                      </a>
                    ) : (
                      <Link href={c.href} className="self-start">
                        <Button variant="outline" className="bg-card">
                          {c.cta}
                          <ArrowRight className="ml-2 w-4 h-4" />
                        </Button>
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Why bundle */}
        <section className="px-6 pb-12">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">What you get from bundling that you can't get separately.</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {WHY_BUNDLE.map((w) => {
                const Icon = w.icon;
                return (
                  <div key={w.title} className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-3 text-primary">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-semibold mb-2">{w.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{w.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Worked example */}
        <section className="px-6 pb-12">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">Worked example.</h2>
            <div className="bg-card border border-border rounded-xl p-6">
              <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                <span className="text-foreground font-medium">Scenario.</span> {WORKED_EXAMPLE.scenario}
              </p>
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-3 text-primary">
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs font-mono uppercase tracking-wider">Guardian Posse track</span>
                  </div>
                  <ul className="space-y-2">
                    {WORKED_EXAMPLE.guardian.map((s) => (
                      <li key={s} className="flex gap-2 text-sm text-foreground/90 leading-6">
                        <span className="text-primary mt-2 shrink-0">▸</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-3 text-primary">
                    <Users className="w-4 h-4" />
                    <span className="text-xs font-mono uppercase tracking-wider">Talent Scout track</span>
                  </div>
                  <ul className="space-y-2">
                    {WORKED_EXAMPLE.talentScout.map((s) => (
                      <li key={s} className="flex gap-2 text-sm text-foreground/90 leading-6">
                        <span className="text-primary mt-2 shrink-0">▸</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground/70 mt-6">
                Outcome at day 60: CMMC L2 evidence package + 3 signed cleared hires, billed on one MSA, audited on one data spine.
              </p>
            </div>
          </div>
        </section>

        {/* Target buyers */}
        <section className="px-6 pb-16">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">If you're one of these, this bundle is for you.</h2>
            <div className="bg-card border border-border rounded-xl p-6">
              <ul className="grid md:grid-cols-2 gap-2">
                {TARGET_BUYERS.map((b) => (
                  <li key={b} className="flex gap-2 text-sm text-foreground/90 leading-6">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-6 pb-24">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl md:text-4xl font-display font-bold mb-4">
              One scope. One assessor-ready package. One signed hire at a time.
            </h2>
            <p className="text-muted-foreground mb-6 leading-relaxed">
              Pricing is a flat monthly number that scales with scope, not seats. The CMMC posture comes with a <span className="text-foreground">work-for-free guarantee</span> on signed scope. The hiring pipeline is metered per active scout.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <a href="mailto:kojie@kojie.works?subject=Bundle%20inquiry%20%E2%80%94%20Compliance%20%2B%20Cleared%20Hiring">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 group">
                  Email kojie@kojie.works
                  <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </a>
            </div>
            <p className="mt-4 text-xs font-mono uppercase tracking-widest text-muted-foreground/60">
              Guardian Posse Cybersecurity · 225 S. Arkansas Avenue, Russellville, AR 72801 · (479) 324-2884
            </p>
          </div>
        </section>
      </main>
      <footer className="bg-background border-t border-border py-8 px-6">
        <div className="flex justify-center"><SdvosbBadge /></div>
      </footer>
    </div>
  );
}
