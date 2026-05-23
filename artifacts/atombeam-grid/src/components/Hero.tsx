import { Link } from 'wouter';

export function Hero() {
  return (
    <section className="relative min-h-[90vh] flex items-center bg-background overflow-hidden border-b border-border">
      <div className="absolute inset-0 scanlines" />
      <div className="absolute inset-0 noise-overlay" />
      
      {/* Glow effect */}
      <div className="absolute top-1/4 -right-1/4 w-[800px] h-[800px] bg-primary/10 blur-[150px] rounded-full pointer-events-none" />

      <div className="container relative z-10 mx-auto px-6 max-w-7xl pt-20 pb-12">
        <div className="max-w-4xl">
          <div className="inline-flex items-center gap-3 mb-8 px-4 py-2 rounded-full border border-border bg-card/50 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Smart Grid Integrations × AtomBeam</span>
          </div>
          
          <h1 className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight leading-[1.05] mb-8">
            Transmit <span className="text-gradient-volt italic font-serif">4x More Data</span><br />
            On Your Existing Grid.
          </h1>
          
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-12 font-mono leading-relaxed">
            SGI delivers 95% on-time grid modernizations. AtomBeam's patented silicon ML compaction makes those rollouts economically viable at scale.
          </p>

          <div className="flex flex-col sm:flex-row gap-4">
            <a 
              href="#visualizer"
              className="px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all text-center uppercase tracking-wide text-sm"
            >
              See Live Telemetry
            </a>
            <a 
              href="#calculator"
              className="px-8 py-4 bg-card border border-border text-foreground font-bold rounded hover:bg-muted transition-all text-center uppercase tracking-wide text-sm"
            >
              Calculate ROI
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
