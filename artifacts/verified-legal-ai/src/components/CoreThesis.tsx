import { ShieldCheck, Scale, FileSearch } from "lucide-react";

export default function CoreThesis() {
  return (
    <section id="thesis" className="py-24 bg-secondary/30 border-y border-border/50">
      <div className="container mx-auto px-4 md:px-8 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-start">
          <div className="lg:col-span-5">
            <h2 className="text-3xl md:text-4xl font-serif font-medium tracking-tight mb-6">
              The discipline of <br />
              <span className="text-muted-foreground">independent verification.</span>
            </h2>
            <p className="text-muted-foreground text-lg leading-relaxed mb-6 font-light">
              This is the same rigorous verification discipline Guardian Posse uses for nuclear-decommissioning math. An independent agent must re-derive and approve the logic before any output ships.
            </p>
            <p className="text-muted-foreground leading-relaxed font-light">
              Here, legal citations are the "calculations" that get independently checked. We do not trust the drafting agent. We verify every assertion against the primary authority corpus.
            </p>
          </div>
          
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-background border border-border/60 rounded-xl p-6 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center mb-4">
                <ShieldCheck className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-serif text-xl font-medium mb-2">Zero Trust Drafting</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                The agent that writes the brief is not permitted to verify its own citations. A secondary, adversarial system checks every claim.
              </p>
            </div>
            
            <div className="bg-background border border-border/60 rounded-xl p-6 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center mb-4">
                <Scale className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-serif text-xl font-medium mb-2">Primary Authority</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                We ground everything in statutes, case law, regulations, and validated secondary sources through a full-text and vector index.
              </p>
            </div>
            
            <div className="bg-background border border-border/60 rounded-xl p-6 shadow-sm sm:col-span-2">
              <div className="w-10 h-10 rounded-lg bg-primary/5 flex items-center justify-center mb-4">
                <FileSearch className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-serif text-xl font-medium mb-2">Mathematical Certainty for Law</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Just as an engineer cannot guess a load-bearing calculation, an attorney cannot guess a holding. Our pipeline treats legal propositions as factual derivations requiring explicit proofs.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
