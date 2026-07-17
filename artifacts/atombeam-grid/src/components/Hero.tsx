import { useEffect, useState } from 'react';
import { useActiveVertical } from '@/hooks/use-active-vertical';
import { VerticalSwitcher } from '@/components/VerticalSwitcher';
import { ChevronDown } from 'lucide-react';

function ScrollCue() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY < 120);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <a
      href="#markets"
      className={`hidden md:flex fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex-col items-center gap-1 rounded-full border border-border bg-background/90 backdrop-blur-sm px-4 py-2 shadow-lg text-muted-foreground hover:text-primary hover:border-primary/50 transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      data-testid="link-scroll-cue"
    >
      <span className="text-[10px] font-mono uppercase tracking-widest">Scroll for platforms</span>
      <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none" />
    </a>
  );
}

export function Hero() {
  const { vertical } = useActiveVertical();
  return (
    <section className="relative min-h-[90vh] flex items-center bg-background overflow-hidden border-b border-border">
      <div className="absolute inset-0 scanlines" />
      <div className="absolute inset-0 noise-overlay" />
      <div className="absolute top-1/4 -right-1/4 w-[800px] h-[800px] bg-primary/10 blur-[150px] rounded-full pointer-events-none" />

      <ScrollCue />

      <div className="container relative z-10 mx-auto px-6 max-w-7xl pt-20 md:pt-24 pb-12">
        <div className="max-w-4xl">
          <div className="inline-flex items-center gap-3 mb-6 px-4 py-2 rounded-full border border-border bg-card/50 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Guardian Posse™ · Critical Infrastructure AI Governance</span>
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
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Switch Vertical</div>
            <VerticalSwitcher compact />
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <a
              href="#markets"
              className="px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all text-center uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)] hover:shadow-[0_0_45px_rgba(0,229,255,0.35)]"
            >
              See Governance Demos
            </a>
            <a
              href="#calculator"
              className="px-8 py-4 bg-card border border-border text-foreground font-bold rounded hover:bg-muted transition-all text-center uppercase tracking-wide text-sm"
            >
              Calculate ROI
            </a>
            <a
              href={`${import.meta.env.BASE_URL}cyber-ai-governance`}
              className="px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all text-center uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
            >
              AI Governance Bridge →
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-primary" /> FAM-AG live · MIA → IAR → ACL → RDP receipt chain
            </span>
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-primary" /> EU AI Act · NIST AI RMF · ISO 42001 · CISA mapped
            </span>
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-primary" /> Isabelle/HOL proved · honest scope
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
