import { useState } from "react";
import { Search, History, GitCompare, Fingerprint, Play, Lock, ShieldCheck, RefreshCw } from "lucide-react";
import Reveal from "@/components/Reveal";
import SubsystemDemo, { type SubsystemKey } from "@/components/SubsystemDemo";

export default function VerificationSubsystem() {
  const [active, setActive] = useState<SubsystemKey | null>(null);

  const agents: { key: SubsystemKey; title: string; icon: React.ReactNode; desc: string }[] = [
    {
      key: "citation-verifier",
      title: "Citation Checker",
      icon: <Search className="w-6 h-6" />,
      desc: "Resolves every cited case or statute to a real, retrievable source and confirms it actually says what the draft claims. Any citation that can't be confirmed is blocked — it never reaches you."
    },
    {
      key: "good-law",
      title: "Good-Law Reviewer",
      icon: <History className="w-6 h-6" />,
      desc: "Checks whether each authority has been overruled, reversed, limited, or superseded since it was decided. The equivalent of running every case through Shepard's or KeyCite — automatically, on every run."
    },
    {
      key: "adversarial",
      title: "Opposing-Argument Stress Test",
      icon: <GitCompare className="w-6 h-6" />,
      desc: "Actively tries to break the draft's reasoning: tests whether the holding actually applies in this jurisdiction, distinguishes dicta from holdings, and searches for counter-authority the draft didn't address."
    },
    {
      key: "provenance",
      title: "Confidence & Source Trail",
      icon: <Fingerprint className="w-6 h-6" />,
      desc: "Scores the reliability of the final answer, attaches a full source trail showing exactly where each claim came from, and immediately flags any answer that falls below the reliance threshold for attorney review."
    }
  ];

  const integrityFeatures = [
    {
      icon: <Lock className="w-5 h-5 text-primary" />,
      title: "Every run is sealed the moment it completes",
      desc: "The question you asked, every source the agents checked, each agent's decision, and the final answer are all recorded and locked together. The record cannot be altered after the fact — if anyone tries, the seal breaks."
    },
    {
      icon: <ShieldCheck className="w-5 h-5 text-primary" />,
      title: "Sources are cryptographically tied to the answer",
      desc: "Each citation is locked to the exact version of the source document it came from. If the underlying document changes after the run, the lock breaks — making any source drift immediately detectable."
    },
    {
      icon: <RefreshCw className="w-5 h-5 text-primary" />,
      title: "Any run can be independently re-verified",
      desc: "You can export any completed run as a self-contained package and re-check it offline — months or years later — to confirm the answer hasn't been changed. Useful for regulatory submissions, malpractice defense, or client audits."
    },
  ];

  return (
    <section id="verification" className="py-24 bg-card/40 border-y border-border/50">
      <div className="container mx-auto px-4 md:px-8 max-w-6xl">

        {/* Four-agent section */}
        <Reveal className="mb-16">
          <h2 className="text-3xl md:text-4xl font-serif font-medium tracking-tight mb-4 text-foreground">
            Four Independent Reviewers
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            Each works separately. None can see another's decision until after they've reported.
            All four must reach agreement before the answer is delivered.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-24">
          {agents.map((agent, i) => (
            <Reveal key={i} delay={i * 90}>
              <button
                type="button"
                onClick={() => setActive(agent.key)}
                className="group card-lift relative w-full text-left bg-background border border-border rounded-xl p-8 shadow-sm hover:shadow-md hover:border-primary/30 h-full overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
                data-testid={`card-subsystem-${agent.key}`}
                aria-label={`See how the ${agent.title} works`}
              >
                <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-primary/[0.05] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="relative w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6 text-primary transition-transform duration-300 group-hover:scale-105">
                  {agent.icon}
                </div>
                <h3 className="relative text-xl font-serif font-medium mb-3 text-foreground">{agent.title}</h3>
                <p className="relative text-muted-foreground leading-relaxed">
                  {agent.desc}
                </p>
                <span className="relative mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary opacity-80 group-hover:opacity-100 transition-opacity">
                  <Play className="w-3.5 h-3.5 fill-current" />
                  See it in motion
                </span>
              </button>
            </Reveal>
          ))}
        </div>

        {/* Integrity / chain-of-custody section */}
        <Reveal>
          <div className="rounded-2xl border border-primary/20 bg-primary/[0.03] p-8 md:p-10">
            <div className="mb-8">
              <p className="text-xs font-mono uppercase tracking-widest text-primary mb-3">Built-in integrity</p>
              <h3 className="text-2xl md:text-3xl font-serif font-medium tracking-tight mb-3 text-foreground">
                A chain of custody for every research session.
              </h3>
              <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed">
                The same integrity controls used in regulated industries — healthcare records, financial audits,
                chain-of-evidence for litigation — applied to legal AI output. Not as a compliance checkbox,
                but as a structural guarantee built into every run.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {integrityFeatures.map((f, i) => (
                <Reveal key={i} delay={i * 100}>
                  <div className="rounded-xl border border-border bg-background p-6 h-full">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                      {f.icon}
                    </div>
                    <h4 className="font-serif font-medium text-base mb-2 text-foreground">{f.title}</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap gap-3 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <span className="h-1.5 w-1.5 bg-primary rounded-full" /> SOC II Type II
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <span className="h-1.5 w-1.5 bg-primary rounded-full" /> EU AI Act Art. 22
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <span className="h-1.5 w-1.5 bg-primary rounded-full" /> NIST AI RMF
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <span className="h-1.5 w-1.5 bg-primary rounded-full" /> ABA Model Rules aligned
              </span>
            </div>
          </div>
        </Reveal>

      </div>

      <SubsystemDemo agentKey={active} onOpenChange={(open) => !open && setActive(null)} />
    </section>
  );
}
