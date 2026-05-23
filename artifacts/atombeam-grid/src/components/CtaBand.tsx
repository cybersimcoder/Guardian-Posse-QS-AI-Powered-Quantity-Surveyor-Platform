import { ArrowRight, BookOpen, Calendar, PlaySquare } from 'lucide-react';

export function CtaBand() {
  return (
    <section className="py-16 bg-primary/5 border-t border-b border-primary/20 relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl h-64 bg-primary/10 blur-[120px] pointer-events-none" />
      
      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          
          <div className="text-center md:text-left">
            <h2 className="text-2xl md:text-3xl font-bold mb-2 text-foreground">Ready to unblock your backhaul?</h2>
            <p className="text-muted-foreground font-mono text-sm uppercase tracking-wider">
              Talk to SGI Engineering about your grid modernization goals.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
            <a 
              href="https://smartgridintegrations.com/contact" 
              target="_blank" rel="noreferrer"
              className="group flex items-center justify-center gap-2 bg-card border border-border hover:border-primary/50 text-foreground px-6 py-4 rounded transition-all text-sm font-bold uppercase tracking-wide"
            >
              <Calendar className="w-4 h-4 text-primary" />
              Book a Technical Demo
            </a>
            
            <a 
              href="https://smartgridintegrations.com/contact" 
              target="_blank" rel="noreferrer"
              className="group flex items-center justify-center gap-2 bg-card border border-border hover:border-primary/50 text-foreground px-6 py-4 rounded transition-all text-sm font-bold uppercase tracking-wide"
            >
              <BookOpen className="w-4 h-4 text-primary" />
              Request the Spec Sheet
            </a>
            
            <a 
              href="https://smartgridintegrations.com/contact" 
              target="_blank" rel="noreferrer"
              className="group flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-4 rounded transition-all text-sm font-bold uppercase tracking-wide shadow-[0_0_20px_rgba(212,255,0,0.2)] hover:shadow-[0_0_30px_rgba(212,255,0,0.3)] hover:bg-primary/90"
            >
              <PlaySquare className="w-4 h-4" />
              Start a Pilot — 30 Days
            </a>
          </div>

        </div>
      </div>
    </section>
  );
}
