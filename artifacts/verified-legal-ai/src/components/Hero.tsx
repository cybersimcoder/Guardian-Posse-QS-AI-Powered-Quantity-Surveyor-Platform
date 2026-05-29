export default function Hero() {
  return (
    <section className="relative pt-24 pb-32 md:pt-36 md:pb-48 overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(hsl(var(--muted-foreground)/0.1)_1px,transparent_1px)] [background-size:24px_24px] opacity-50" />
      
      <div className="container mx-auto px-4 md:px-8 max-w-5xl text-center">
        <div className="inline-flex items-center rounded-full border border-border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 text-muted-foreground mb-8">
          A Guardian Posse System
        </div>
        
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-serif font-medium tracking-tight text-primary leading-[1.1] mb-8">
          A chain of custody <br className="hidden md:inline" />
          <span className="text-muted-foreground">for legal reasoning.</span>
        </h1>
        
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-12 font-light">
          Every claim is traced to primary authority. Every citation is independently verified before it ever reaches a lawyer. Built for litigators and in-house counsel who cannot afford a hallucinated or overruled citation.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <a 
            href="#architecture" 
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-primary-foreground hover:bg-primary/90 h-11 px-8"
            data-testid="button-view-architecture"
          >
            View Architecture
          </a>
          <a 
            href="#thesis" 
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-11 px-8"
            data-testid="button-read-thesis"
          >
            Read the Thesis
          </a>
        </div>
      </div>
    </section>
  );
}
