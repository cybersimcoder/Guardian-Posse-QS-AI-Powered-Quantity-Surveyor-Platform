import { useState } from "react";
import { Search, History, GitCompare, Fingerprint, Play } from "lucide-react";
import Reveal from "@/components/Reveal";
import SubsystemDemo, { type SubsystemKey } from "@/components/SubsystemDemo";

export default function VerificationSubsystem() {
  const [active, setActive] = useState<SubsystemKey | null>(null);

  const agents: { key: SubsystemKey; title: string; icon: React.ReactNode; desc: string }[] = [
    {
      key: "citation-verifier",
      title: "Citation-Verifier Agent",
      icon: <Search className="w-6 h-6" />,
      desc: "Resolves every cite to a real source; confirms it actually supports the proposition. Kills hallucinated or misquoted authority."
    },
    {
      key: "good-law",
      title: "Citator / Good-Law Check",
      icon: <History className="w-6 h-6" />,
      desc: "Flags overruled, reversed, or superseded authority before it is relied on in any argument."
    },
    {
      key: "adversarial",
      title: "Adversarial Reviewer",
      icon: <GitCompare className="w-6 h-6" />,
      desc: "Red-teams the reasoning: tests jurisdiction fit, holding vs dicta, and proactively searches for missing counter-authority."
    },
    {
      key: "provenance",
      title: "Provenance & Confidence",
      icon: <Fingerprint className="w-6 h-6" />,
      desc: "Scores certainty, attaches an explicit source trail, and immediately escalates low-confidence findings to a human."
    }
  ];

  return (
    <section id="verification" className="py-24 bg-secondary/30 border-y border-border/50">
      <div className="container mx-auto px-4 md:px-8 max-w-6xl">
        <Reveal className="mb-16">
          <h2 className="text-3xl md:text-4xl font-serif font-medium tracking-tight mb-4 text-foreground">
            The Verification Subsystem
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl">
            A multi-agent, adversarial check that sits beneath the Verification Gate. It feeds pass, flag, or block decisions back up to the main pipeline.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
      </div>

      <SubsystemDemo agentKey={active} onOpenChange={(open) => !open && setActive(null)} />
    </section>
  );
}
