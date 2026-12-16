import { Link } from "wouter";
import { ShieldCheck } from "lucide-react";

export function GridFooter() {
  return (
    <footer className="gp-qs-brand border-t border-[hsl(var(--gp-forest-border))] bg-[hsl(var(--gp-forest-base))] pt-8 pb-7 px-5">
      <div className="mx-auto max-w-[76rem] flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-[hsl(var(--gp-forest-gold))] shrink-0" aria-hidden="true" />
          <div className="leading-tight">
            <div className="gw-display text-lg">Guardian Posse <span className="text-[hsl(var(--gp-forest-gold))]">Grid</span></div>
            <div className="text-[0.75rem] text-muted-foreground">Service-Disabled Veteran-Owned Small Business (SDVOSB) &middot; Guardian Posse, LLC</div>
          </div>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-[0.8rem] text-muted-foreground">
          <Link href="/" className="gw-focus hover:text-foreground">Grid home</Link>
          <Link href="/contact" className="gw-focus hover:text-foreground">Contact</Link>
          <a href="https://guardianposse.com" className="gw-focus hover:text-foreground">guardianposse.com</a>
          <span>&copy; {new Date().getFullYear()} Guardian Posse, LLC. All rights reserved.</span>
        </nav>
      </div>
    </footer>
  );
}
