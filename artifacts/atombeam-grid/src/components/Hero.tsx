import { useActiveVertical } from '@/hooks/use-active-vertical';
import { VerticalSwitcher } from '@/components/VerticalSwitcher';

export function Hero() {
  const { vertical } = useActiveVertical();
  return (
    <section className="relative min-h-[90vh] flex items-center bg-background overflow-hidden border-b border-border">
      <div className="absolute inset-0 scanlines" />
      <div className="absolute inset-0 noise-overlay" />
      <div className="absolute top-1/4 -right-1/4 w-[800px] h-[800px] bg-primary/10 blur-[150px] rounded-full pointer-events-none" />

      <div className="container relative z-10 mx-auto px-6 max-w-7xl pt-20 pb-12">
        <div className="max-w-4xl">
          <div className="inline-flex items-center gap-3 mb-6 px-4 py-2 rounded-full border border-border bg-card/50 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Kojie.Works × Energration × AtomBeam · {vertical.shortName}</span>
          </div>

          <h1 className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight leading-[1.05] mb-8">
            {vertical.heroLine.split(' ').slice(0, -1).join(' ')}{' '}
            <span className="text-gradient-volt italic font-serif">{vertical.heroLine.split(' ').slice(-1).join(' ')}</span><br />
            {vertical.heroAccent}
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-8 font-mono leading-relaxed">
            {vertical.positioning}
          </p>

          <div className="mb-10">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Switch Vertical</div>
            <VerticalSwitcher compact />
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <a
              href="#markets"
              className="px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all text-center uppercase tracking-wide text-sm"
            >
              See Named Accounts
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
