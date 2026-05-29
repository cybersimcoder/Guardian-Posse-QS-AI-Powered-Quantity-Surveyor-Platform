import Reveal from "@/components/Reveal";

export default function Hero() {
  return (
    <section className="relative pt-24 pb-32 md:pt-36 md:pb-48 overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(hsl(var(--muted-foreground)/0.08)_1px,transparent_1px)] [background-size:24px_24px] opacity-60" />

      {/* Ambient depth — animated glow fields */}
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="glow-blob animate-drift absolute -top-24 -left-16 w-[460px] h-[460px] bg-primary/10" />
        <div className="glow-blob animate-float-slow absolute top-32 -right-20 w-[400px] h-[400px] bg-[hsl(199_89%_45%/0.10)]" />
        <div className="glow-blob absolute bottom-0 left-1/3 w-[360px] h-[200px] bg-primary/[0.06]" />
      </div>

      <div className="container mx-auto px-4 md:px-8 max-w-5xl text-center">
        <Reveal>
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 backdrop-blur px-3 py-1 text-xs font-semibold text-foreground shadow-sm mb-8">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
            </span>
            A Guardian Posse <span className="mx-0.5 text-primary">&times;</span> Energration System
          </div>
        </Reveal>

        <Reveal delay={80}>
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-serif font-medium tracking-tight text-primary leading-[1.1] mb-8">
            A chain of custody <br className="hidden md:inline" />
            <span className="text-sheen">for legal reasoning.</span>
          </h1>
        </Reveal>

        <Reveal delay={160}>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-12">
            Every claim is traced to primary authority. Every citation is independently verified before it ever reaches a lawyer. Built for litigators and in-house counsel who cannot afford a hallucinated or overruled citation.
          </p>
        </Reveal>

        <Reveal delay={240}>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="#architecture"
              className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-lg hover:-translate-y-0.5 h-11 px-8"
              data-testid="button-view-architecture"
            >
              View Architecture
              <span className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </a>
            <a
              href="#thesis"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 border border-input bg-background/80 backdrop-blur hover:bg-accent hover:text-accent-foreground hover:-translate-y-0.5 h-11 px-8"
              data-testid="button-read-thesis"
            >
              Read the Thesis
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
