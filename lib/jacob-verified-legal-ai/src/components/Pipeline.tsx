import { useState } from "react";
import { Database, ArrowRight, BrainCircuit, FileSignature, ShieldAlert, CheckCircle2, Play } from "lucide-react";
import Reveal from "@/components/Reveal";
import PipelineDemo, { type PipelineKey } from "@/components/PipelineDemo";

export default function Pipeline() {
  const [active, setActive] = useState<PipelineKey | null>(null);

  const steps: { key: PipelineKey; number: string; title: string; desc: string; icon: React.ReactNode }[] = [
    {
      key: "legal-query",
      number: "01",
      title: "You Brief the System",
      desc: "Practice area, jurisdiction, type of work product, your question, and the opposing argument you want stress-tested.",
      icon: <FileSignature className="w-5 h-5" />
    },
    {
      key: "orchestrator",
      number: "02",
      title: "Issue Decomposition",
      desc: "An orchestrating model breaks the question into sub-issues, routes each to the right retrieval path, and plans the verification pass.",
      icon: <BrainCircuit className="w-5 h-5" />
    },
    {
      key: "drafting",
      number: "03",
      title: "Draft Produced",
      desc: "A drafting model writes the initial answer and attaches candidate citations pulled from the verified corpus. Nothing here is trusted yet.",
      icon: <FileSignature className="w-5 h-5" />
    },
    {
      key: "gate",
      number: "04",
      title: "Four-Agent Review",
      desc: "Four independent agents interrogate the draft simultaneously: Are the sources real? Still good law? Does the reasoning survive the other side's argument? Is the chain of custody intact?",
      icon: <ShieldAlert className="w-5 h-5" />
    },
    {
      key: "verified-answer",
      number: "05",
      title: "Verified Answer Delivered",
      desc: "Reasoned answer, verified citations, confidence score, caveats, and a sealed audit record — all delivered together.",
      icon: <CheckCircle2 className="w-5 h-5" />
    }
  ];

  return (
    <section id="architecture" className="relative py-32 overflow-hidden">
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="glow-blob animate-float-slow absolute top-24 right-0 w-[420px] h-[320px] bg-primary/[0.05]" />
      </div>

      <div className="container mx-auto px-4 md:px-8 max-w-6xl">
        <Reveal className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-serif font-medium tracking-tight mb-4 text-foreground">
            How a Run Works
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            A straight line from your question to a verified answer — every step visible, every source checked, every decision recorded.
          </p>
        </Reveal>

        <div className="relative">
          {/* Corpus block */}
          <Reveal>
            <button
              type="button"
              onClick={() => setActive("corpus")}
              className="group card-lift mb-12 border border-border/80 bg-card/60 p-6 rounded-xl text-center max-w-md mx-auto relative z-10 shadow-sm hover:shadow-md hover:border-primary/30 block w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
              data-testid="card-pipeline-corpus"
              aria-label="See how the Primary Authority Corpus works"
            >
              <div className="flex items-center justify-center gap-3 mb-2">
                <Database className="w-5 h-5 text-primary" />
                <h3 className="font-serif font-medium text-lg text-foreground">Verified Knowledgebase</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                Statutes, case law, regulations, secondary sources —<br />
                continuously updated and indexed for retrieval.
                <span className="font-mono text-xs text-primary/80 mt-1 block tracking-wide">VECTOR + FULL-TEXT INDEX</span>
              </p>
              <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary opacity-80 group-hover:opacity-100 transition-opacity">
                <Play className="w-3 h-3 fill-current" />
                See it in motion
              </span>
            </button>
          </Reveal>

          <div className="hidden lg:block absolute left-1/2 top-[120px] bottom-0 w-px bg-gradient-to-b from-primary/40 via-border to-transparent -translate-x-1/2 -z-10" />

          {/* Pipeline stages */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 lg:gap-2 relative z-10">
            {steps.map((step, i) => (
              <div key={step.key} className="flex-1 flex flex-col lg:flex-row items-center gap-2 group">
                <Reveal delay={i * 110} className="w-full h-full">
                  <button
                    type="button"
                    onClick={() => setActive(step.key)}
                    className="card-lift bg-background border border-border rounded-lg p-5 w-full flex flex-col items-center text-center shadow-sm hover:border-primary/40 hover:shadow-md h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2"
                    data-testid={`card-pipeline-${step.key}`}
                    aria-label={`See how ${step.title} works`}
                  >
                    <div className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold mb-4 font-mono shadow-sm">
                      {step.number}
                    </div>
                    <div className="text-primary mb-2">{step.icon}</div>
                    <h4 className="font-serif font-medium text-[15px] mb-2 text-foreground">{step.title}</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {step.desc}
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="w-3 h-3 fill-current" />
                      See it
                    </span>
                  </button>
                </Reveal>
                {i < steps.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center px-1 text-primary/40">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                )}
                {i < steps.length - 1 && (
                  <div className="lg:hidden flex items-center justify-center py-2 text-primary/40">
                    <ArrowRight className="w-4 h-4 rotate-90" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <PipelineDemo pipelineKey={active} onOpenChange={(open) => !open && setActive(null)} />
    </section>
  );
}
