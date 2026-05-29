import { Search, History, GitCompare, Fingerprint } from "lucide-react";

export default function VerificationSubsystem() {
  const agents = [
    {
      title: "Citation-Verifier Agent",
      icon: <Search className="w-6 h-6" />,
      desc: "Resolves every cite to a real source; confirms it actually supports the proposition. Kills hallucinated or misquoted authority."
    },
    {
      title: "Citator / Good-Law Check",
      icon: <History className="w-6 h-6" />,
      desc: "Flags overruled, reversed, or superseded authority before it is relied on in any argument."
    },
    {
      title: "Adversarial Reviewer",
      icon: <GitCompare className="w-6 h-6" />,
      desc: "Red-teams the reasoning: tests jurisdiction fit, holding vs dicta, and proactively searches for missing counter-authority."
    },
    {
      title: "Provenance & Confidence",
      icon: <Fingerprint className="w-6 h-6" />,
      desc: "Scores certainty, attaches an explicit source trail, and immediately escalates low-confidence findings to a human."
    }
  ];

  return (
    <section id="verification" className="py-24 bg-primary text-primary-foreground">
      <div className="container mx-auto px-4 md:px-8 max-w-6xl">
        <div className="mb-16">
          <h2 className="text-3xl md:text-4xl font-serif font-medium tracking-tight mb-4">
            The Verification Subsystem
          </h2>
          <p className="text-primary-foreground/70 text-lg max-w-2xl font-light">
            A multi-agent, adversarial check that sits beneath the Verification Gate. It feeds pass, flag, or block decisions back up to the main pipeline.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {agents.map((agent, i) => (
            <div key={i} className="bg-primary-foreground/5 border border-primary-foreground/10 rounded-xl p-8 hover:bg-primary-foreground/10 transition-colors">
              <div className="w-12 h-12 rounded-lg bg-primary-foreground/10 flex items-center justify-center mb-6 text-primary-foreground">
                {agent.icon}
              </div>
              <h3 className="text-xl font-serif font-medium mb-3">{agent.title}</h3>
              <p className="text-primary-foreground/70 leading-relaxed font-light">
                {agent.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
