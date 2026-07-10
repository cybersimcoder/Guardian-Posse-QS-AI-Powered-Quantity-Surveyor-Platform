import { ArrowUpRight, ShieldCheck, ScrollText, Lock } from 'lucide-react';
import { useActiveVertical } from '@/hooks/use-active-vertical';

export function LiveProductCta() {
  const { vertical } = useActiveVertical();
  const product = vertical.liveProduct;
  const onPrem = vertical.onPremPipeline;
  if (!product && !onPrem) return null;

  return (
    <section className="py-10 bg-background border-t border-border relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl h-64 bg-primary/10 blur-[120px] pointer-events-none" />

      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        <div className="border border-primary/30 bg-card rounded-xl p-8 md:p-10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-primary/5 blur-[120px] pointer-events-none" />
          <div className="relative z-10">
            {product && (
              <>
                <div className="flex items-center gap-3 mb-5">
                  <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse motion-reduce:animate-none" /> Live product
                  </span>
                </div>

                <h2 className="text-2xl md:text-4xl font-bold mb-4 text-foreground">
                  This vertical is live: {product.name}
                </h2>
                <p className="text-muted-foreground text-base md:text-lg leading-relaxed max-w-3xl mb-8">
                  {product.tagline}
                </p>

                <div className="flex flex-col sm:flex-row gap-4">
                  <a
                    href={product.url}
                    data-testid="link-live-product"
                    className="group inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_20px_rgba(0,229,255,0.2)] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)]"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {product.cta}
                    <ArrowUpRight className="w-4 h-4" />
                  </a>

                  {product.processUrl && (
                    <a
                      href={product.processUrl}
                      data-testid="link-live-product-process"
                      className="group inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-background text-foreground font-bold rounded hover:border-primary/50 transition-all uppercase tracking-wide text-sm"
                    >
                      <ScrollText className="w-4 h-4 text-primary" />
                      See the verification process
                    </a>
                  )}
                </div>

                <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed mt-6 max-w-3xl">
                  {product.name} is a shipping product. Guardian Posse compaction and ROI figures for this vertical remain
                  mathematical estimates pending benchmark validation; vertical positioning stays backend /
                  non-customer-facing with no claims about legal outcomes. The public pages are open; running the
                  live verification demo (and the Knowledgebase / Replay views) requires a free sign-in.
                </p>
              </>
            )}

            {onPrem && (
              <div className={product ? 'mt-10 pt-8 border-t border-border' : ''}>
                <div className="flex items-center gap-3 mb-5">
                  <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
                    <Lock className="w-3 h-3" /> On-prem backend capability
                  </span>
                </div>

                <h2 className="text-2xl md:text-4xl font-bold mb-4 text-foreground">
                  {onPrem.name}
                </h2>
                <p className="text-muted-foreground text-base md:text-lg leading-relaxed max-w-3xl mb-8">
                  {onPrem.tagline}
                </p>

                <a
                  href={onPrem.url}
                  data-testid="link-onprem-pipeline"
                  className="group inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_20px_rgba(0,229,255,0.2)] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)]"
                >
                  <Lock className="w-4 h-4" />
                  {onPrem.cta}
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
