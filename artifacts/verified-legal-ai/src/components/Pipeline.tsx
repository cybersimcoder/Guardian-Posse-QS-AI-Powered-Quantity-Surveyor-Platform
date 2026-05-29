import { Database, ArrowRight, BrainCircuit, FileSignature, ShieldAlert, CheckCircle2 } from "lucide-react";
import Reveal from "@/components/Reveal";

export default function Pipeline() {
  const steps = [
    {
      number: "01",
      title: "Legal Query",
      desc: "Question + Jurisdiction + Matter Context.",
      icon: <FileSignature className="w-5 h-5" />
    },
    {
      number: "02",
      title: "Frontier LLM Orchestrator",
      desc: "Decomposes the issue, plans sub-questions, routes retrieval.",
      icon: <BrainCircuit className="w-5 h-5" />
    },
    {
      number: "03",
      title: "Drafting Agent",
      desc: "Composes the argument; attaches candidate citations from retrieved authority.",
      icon: <FileSignature className="w-5 h-5" />
    },
    {
      number: "04",
      title: "Verification Gate",
      desc: "Nothing ships unverified: pass / flag / block.",
      icon: <ShieldAlert className="w-5 h-5" />
    },
    {
      number: "05",
      title: "Verified Answer",
      desc: "Reasoned answer + verified citations + confidence + provenance.",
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
            The Verified Pipeline
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            A linear, deterministic flow from query to verified brief, grounded by a massive, continuously updated corpus of primary authority.
          </p>
        </Reveal>

        <div className="relative">
          {/* Corpus block */}
          <Reveal>
            <div className="card-lift mb-12 border border-border/80 bg-secondary/30 p-6 rounded-xl text-center max-w-md mx-auto relative z-10 shadow-sm hover:shadow-md hover:border-primary/30">
              <div className="flex items-center justify-center gap-3 mb-2">
                <Database className="w-5 h-5 text-primary" />
                <h3 className="font-serif font-medium text-lg text-foreground">Primary Authority Corpus</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                Statutes, case law, regulations, secondary sources.<br/>
                <span className="font-mono text-xs text-primary/80 mt-1 block tracking-wide">VECTOR + FULL-TEXT INDEX</span>
              </p>
            </div>
          </Reveal>

          <div className="hidden lg:block absolute left-1/2 top-[120px] bottom-0 w-px bg-gradient-to-b from-primary/40 via-border to-transparent -translate-x-1/2 -z-10" />

          {/* Pipeline stages */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 lg:gap-2 relative z-10">
            {steps.map((step, i) => (
              <div key={i} className="flex-1 flex flex-col lg:flex-row items-center gap-2 group">
                <Reveal delay={i * 110} className="w-full h-full">
                  <div className="card-lift bg-background border border-border rounded-lg p-5 w-full flex flex-col items-center text-center shadow-sm hover:border-primary/40 hover:shadow-md h-full">
                    <div className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold mb-4 font-mono shadow-sm">
                      {step.number}
                    </div>
                    <div className="text-primary mb-2">{step.icon}</div>
                    <h4 className="font-serif font-medium text-[15px] mb-2 text-foreground">{step.title}</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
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
    </section>
  );
}
