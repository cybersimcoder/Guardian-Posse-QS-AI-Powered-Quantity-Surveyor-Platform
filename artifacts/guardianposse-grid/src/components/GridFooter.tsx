import { ShieldCheck } from "lucide-react";

export function GridFooter() {
  return (
    <footer className="border-t border-border bg-background pt-8 pb-6 px-6">
      <div className="container mx-auto max-w-5xl">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <div className="leading-tight text-left">
              <div className="text-xs font-bold tracking-wider text-foreground">SDVOSB</div>
              <div className="text-xs text-muted-foreground tracking-wide">Service-Disabled Veteran-Owned Small Business &middot; Guardian Posse, LLC</div>
            </div>
          </div>
          <div className="text-[13px] font-mono text-muted-foreground/40 text-center sm:text-right leading-relaxed">
            <span className="text-violet-400/70 font-bold">AI Governer</span>
            <sup className="text-[7px] text-cyan-400/70">RTOS</sup>
            {' '}·{' '}
            <span style={{ color: '#00E5FF', opacity: 0.7 }}>VeriGate</span>
            {' '}·{' '}
            <span className="text-amber-400/70">Nucleus</span>
            <sup className="text-[7px] text-green-400/70">RTOS</sup>
            {' '}· © {new Date().getFullYear()} Guardian Posse, LLC. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}
