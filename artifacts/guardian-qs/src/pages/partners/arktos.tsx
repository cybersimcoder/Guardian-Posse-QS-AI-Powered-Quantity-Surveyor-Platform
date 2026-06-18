import { useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  ShieldCheck, ArrowUpRight, ArrowRight, Cpu, Crosshair, Radio,
  FileBadge, Building2, ExternalLink, Shield,
} from "lucide-react";

const ARKTOS_URL = "https://ark-tos.com/";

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

export default function ArktosPartner() {
  useEffect(() => {
    document.title = "Ark-Tos × Guardian Posse™ — Featured Partner";
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-background/95">
      <SiteMeta
        title="Ark-Tos × Guardian Posse™ — Featured Partner"
        description="Ark-Tos is a featured partner in the Guardian Posse™ network — defense technology, AI workflow automation, and offensive cybersecurity led by founder Chris Grauel, alongside Verified AI Systems by James 'Kojie' Collins."
        canonical="https://kojie.works/partners/arktos"
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/50">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-5xl px-6 py-20 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
            <ShieldCheck className="h-3.5 w-3.5" />
            Featured Partner
          </div>
          <img
            src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
            alt="Guardian Posse"
            className="mx-auto mb-6 h-24 w-24 object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.25)]"
          />
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
            Ark-Tos <span className="text-border">×</span>{" "}
            <span className="whitespace-nowrap">
              Guardian Posse<span className="text-primary">™</span>
            </span>
          </h1>
          <p className="mt-4 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            Threat intelligence, defense technology, and AI workflow automation —
            paired with the verified-AI discipline behind Guardian Posse™. A
            partnership grounded in two builders: <span className="text-foreground font-medium">Chris Grauel</span> of
            Ark-Tos and <span className="text-foreground font-medium">James &ldquo;Kojie&rdquo; Collins</span> of
            Guardian Posse™.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={ARKTOS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              data-testid="link-arktos-external"
            >
              Visit ark-tos.com
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <a
              href="/atombeam-grid/team"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              data-testid="link-chris-grauel"
            >
              Chris Grauel — capability profile
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="mx-auto max-w-5xl px-6 py-16">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
            Demonstrated capabilities
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            What Ark-Tos brings to the partnership — grounded in a verifiable
            career record, not a sales pitch.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="rounded-xl border border-border bg-card/50 backdrop-blur p-7"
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
              </div>
            );
          })}
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground max-w-3xl mx-auto leading-relaxed">
          Capabilities reflect Chris Grauel&rsquo;s résumé record; proficiency is a
          self-assessment, not a third-party certification. Client names and
          engagement specifics are withheld by request. No figures, customers, or
          unreleased products from any confidential investor material are
          reproduced here.
        </p>
      </section>

      {/* Principals */}
      <section className="border-t border-border/50 bg-background/50">
        <div className="mx-auto max-w-5xl px-6 py-16">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
              The people behind it
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <a
              href="/atombeam-grid/team"
              className="group rounded-xl border border-border bg-card/50 p-7 transition-all hover:border-primary hover:-translate-y-0.5"
              data-testid="link-principal-grauel"
            >
              <p className="text-xs font-mono uppercase tracking-widest text-primary">Ark-Tos</p>
              <h3 className="mt-2 text-xl font-semibold text-foreground">Chris Grauel</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Founder &amp; CEO, Ark-Tos · Defense Technology Architect &amp; AI/Cyber Lead.
                Veteran-owned founder spanning AI workflow automation, offensive security
                and forensics, and tactical defense systems. A court-qualified
                cybersecurity expert — accepted by a court of law to provide expert
                testimony.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                View full capability matrix
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </a>
            <a
              href="/about"
              className="group rounded-xl border border-border bg-card/50 p-7 transition-all hover:border-primary hover:-translate-y-0.5"
              data-testid="link-principal-collins"
            >
              <p className="text-xs font-mono uppercase tracking-widest text-primary">Guardian Posse™</p>
              <h3 className="mt-2 text-xl font-semibold text-foreground">James &ldquo;Kojie&rdquo; Collins</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Founder of Verified AI Systems. Built the multi-agent verification
                engine behind Guardian QS, Kojie Tools, and AutoSpec — the math gates
                that come before any product — now extended by KAIROS, a Hermes agentic
                AI architecture coordinating the twelve-agent Guardian Posse.
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                Read the origin story
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </a>
          </div>
        </div>
      </section>

      {/* CTA / footer */}
      <section className="border-t border-border/50">
        <div className="mx-auto max-w-5xl px-6 py-12 text-center">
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
