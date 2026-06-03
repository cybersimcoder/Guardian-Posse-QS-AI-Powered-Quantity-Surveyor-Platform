import { useState } from "react";
import { ShieldCheck, Scale, FileSearch, Play } from "lucide-react";
import Reveal from "@/components/Reveal";
import ThesisDemo, { type ThesisKey } from "@/components/ThesisDemo";

export default function CoreThesis() {
  const [active, setActive] = useState<ThesisKey | null>(null);

  const cards: { key: ThesisKey; icon: React.ReactNode; title: string; desc: string; wide?: boolean }[] = [
    {
      key: "zero-trust",
      icon: <ShieldCheck className="w-5 h-5 text-primary" />,
      title: "Zero Trust Drafting",
      desc: "The agent that writes the brief is not permitted to verify its own citations. A secondary, adversarial system checks every claim.",
    },
    {
      key: "primary-authority",
      icon: <Scale className="w-5 h-5 text-primary" />,
      title: "Primary Authority",
      desc: "We ground everything in statutes, case law, regulations, and validated secondary sources through a full-text and vector index.",
    },
    {
      key: "math-certainty",
      icon: <FileSearch className="w-5 h-5 text-primary" />,
      title: "Mathematical Certainty for Law",
      desc: "Just as an engineer cannot guess a load-bearing calculation, an attorney cannot guess a holding. Our pipeline treats legal propositions as factual derivations requiring explicit proofs.",
      wide: true,
    },
  ];

  return (
    <section id="thesis" className="py-24 bg-secondary/30 border-y border-border/50">
      <div className="container mx-auto px-4 md:px-8 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-start">
          <Reveal className="lg:col-span-5">
            <h2 className="text-3xl md:text-4xl font-serif font-medium tracking-tight mb-6 text-foreground">
              The discipline of <br />
              <span className="text-primary">independent verification.</span>
            </h2>
            <p className="text-muted-foreground text-lg leading-relaxed mb-6">
              This is the same rigorous verification discipline Guardian Posse uses for nuclear-decommissioning math. An independent agent must re-derive and approve the logic before any output ships.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Here, legal citations are the "calculations" that get independently checked. We do not trust the drafting agent. We verify every assertion against the primary authority corpus.
            </p>
            <p className="mt-6 text-sm leading-relaxed text-foreground border-l-2 border-primary/60 pl-4">
              It traces back to the rule Guardian Posse was founded on — <span className="text-primary font-medium">never act alone.</span>{" "}
              Nothing the drafting agent claims is trusted until a second, independent agent re-derives it and the two agree.
              Family is the reason; verification is how we keep it.
            </p>
          </Reveal>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {cards.map((card, i) => (
              <Reveal key={card.key} delay={80 + i * 80} className={card.wide ? "sm:col-span-2" : ""}>
                <button
                  type="button"
                  onClick={() => setActive(card.key)}
                  className="group card-lift w-full text-left bg-background border border-border/60 rounded-xl p-6 shadow-sm hover:shadow-md hover:border-primary/30 h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
                  data-testid={`card-thesis-${card.key}`}
                  aria-label={`See how ${card.title} works`}
                >
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-105">
                    {card.icon}
                  </div>
                  <h3 className="font-serif text-xl font-medium mb-2 text-foreground">{card.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {card.desc}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary opacity-80 group-hover:opacity-100 transition-opacity">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    See it in motion
                  </span>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </div>

      <ThesisDemo thesisKey={active} onOpenChange={(open) => !open && setActive(null)} />
    </section>
  );
}
