import { Link } from "wouter";
import { Check, Lock, FileText, FolderGit2, History, GitBranch, ArrowUpRight } from "lucide-react";

const FREE = [
  "All 30 AutoSpec I&C calculators",
  "200+ calculators across Kojie.works",
  "Full physics-first math — no black boxes",
  "Every standard reference shown inline",
  "Copy IEEE / footnote citations",
  "No login, no paywall, ever",
];

const PRO: { icon: typeof FileText; label: string; desc: string }[] = [
  {
    icon: FolderGit2,
    label: "Saved projects",
    desc: "Tie every calculation to a job instead of a throwaway tab. Reopen, re-run, and compare scenarios per site.",
  },
  {
    icon: GitBranch,
    label: "Cross-tool sessions",
    desc: "Drive, load, code, and standard resolve through one shared model. Change an input once; every linked tool updates.",
  },
  {
    icon: FileText,
    label: "Stamped spec sheets",
    desc: "Branded, PE-ready PDF exports with a revision block and a full input/output appendix — ready for the submittal package.",
  },
  {
    icon: History,
    label: "Revision history & audit trail",
    desc: "Who changed what, when. A defensible record for SIL, LOPA, and PSM determinations.",
  },
  {
    icon: ArrowUpRight,
    label: "Guardian QS handoff",
    desc: "Push LOPA, SIL, and residual-risk results straight into NRC compliance workflows, ALARA tracking, and the live risk register.",
  },
  {
    icon: Lock,
    label: "Team seats & priority support",
    desc: "Shared project library across your engineers, with priority response on standards and tooling questions.",
  },
];

export default function Pro() {
  return (
    <div className="max-w-5xl mx-auto space-y-14">
      <div>
        <div className="inline-flex items-center gap-2 mb-4 border border-primary/40 bg-primary/10 text-primary text-[10px] font-mono px-2.5 py-1 rounded tracking-[0.2em] uppercase">
          AutoSpec Pro
        </div>
        <h1 className="text-4xl font-mono font-bold tracking-tight text-foreground mb-3 uppercase">
          The math is free. The workspace is Pro.
        </h1>
        <p className="text-muted-foreground text-base border-l-2 border-primary pl-4 py-1 leading-relaxed max-w-2xl">
          Every calculator stays free, forever — that's a promise. AutoSpec Pro is the layer on top of the math:
          the typed ontology working as a project workspace, so your numbers become a defensible, exportable record
          instead of a tab you close.
        </p>
      </div>

      {/* Tier comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Free */}
        <div className="border border-border/60 rounded-xl p-7 bg-card/50 flex flex-col">
          <div className="flex items-baseline justify-between mb-1">
            <h2 className="font-mono font-bold text-lg text-foreground tracking-tight">FREE</h2>
            <span className="font-mono text-2xl font-bold text-foreground">$0</span>
          </div>
          <p className="text-xs text-muted-foreground font-mono mb-6 tracking-wide">The calculators. No account required.</p>
          <ul className="space-y-3 flex-1">
            {FREE.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-foreground/90">
                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/"
            className="mt-7 block text-center font-mono text-xs font-bold tracking-wider uppercase border border-border/80 text-foreground rounded px-4 py-3 hover:border-primary/50 hover:text-primary transition-colors"
          >
            Open the calculators →
          </Link>
        </div>

        {/* Pro */}
        <div className="border border-primary/40 rounded-xl p-7 bg-primary/[0.04] flex flex-col relative shadow-[0_0_0_1px_hsl(var(--primary)/0.1)]">
          <div className="flex items-baseline justify-between mb-1">
            <h2 className="font-mono font-bold text-lg text-primary tracking-tight">AUTOSPEC PRO</h2>
            <span className="font-mono text-sm font-bold text-muted-foreground">Flat monthly</span>
          </div>
          <p className="text-xs text-muted-foreground font-mono mb-6 tracking-wide">
            Priced per scope, not per seat on the math.
          </p>
          <ul className="space-y-4 flex-1">
            {PRO.map((p) => {
              const Icon = p.icon;
              return (
                <li key={p.label} className="flex items-start gap-3">
                  <Icon className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-foreground leading-snug">{p.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{p.desc}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <a
            href="https://energration.com/contact"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-7 block text-center font-mono text-xs font-bold tracking-wider uppercase bg-primary text-primary-foreground rounded px-4 py-3 hover:bg-primary/90 transition-colors"
          >
            Start AutoSpec Pro →
          </a>
        </div>
      </div>

      {/* Why a Pro tier */}
      <section className="border-t border-border/50 pt-12">
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-xs font-mono font-bold tracking-[0.2em] text-muted-foreground uppercase">Why charge for this</h2>
          <div className="flex-1 h-px bg-border/60" />
        </div>
        <p className="text-muted-foreground text-sm border-l-2 border-primary/30 pl-4 leading-relaxed max-w-3xl">
          We give the math away on purpose — a SIL, LOPA, or VFD calculation should never sit behind a paywall.
          What an engineering team actually pays for is everything <span className="text-foreground">around</span> the
          number: keeping it, stamping it, proving who changed it, and carrying it into a regulated project.
          That's the Pro tier. Same as Verified Legal AI charges for verification, not for the law.
        </p>
      </section>
    </div>
  );
}
