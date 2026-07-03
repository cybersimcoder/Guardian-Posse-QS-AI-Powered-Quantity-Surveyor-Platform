import { Link } from "wouter";
import { ShieldCheck } from "lucide-react";

export default function Footer() {
  return (
    <footer className="py-12 border-t border-border bg-background">
      <div className="container mx-auto px-4 md:px-8 flex flex-col gap-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-4 h-4 bg-primary rounded-sm" />
            <div className="flex flex-col leading-none gap-0.5">
              <span className="font-serif font-medium">Verified Legal AI</span>
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                A Guardian Posse<span className="text-primary">™</span> system
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-5 text-sm text-muted-foreground">
            <Link href="/demo" className="hover:text-foreground transition-colors" data-testid="link-footer-demo">Demo <span className="text-[11px] text-muted-foreground/60">(sign-in)</span></Link>
            <Link href="/legal?tab=privacy" className="hover:text-foreground transition-colors" data-testid="link-footer-privacy">Privacy</Link>
            <Link href="/legal?tab=terms" className="hover:text-foreground transition-colors" data-testid="link-footer-terms">Terms</Link>
            <Link href="/legal?tab=cookies" className="hover:text-foreground transition-colors" data-testid="link-footer-cookies">Cookies</Link>
          </nav>
        </div>

        <div className="flex justify-center md:justify-start">
          <div className="inline-flex items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2" data-testid="badge-sdvosb">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <div className="leading-tight text-left">
              <div className="text-xs font-bold tracking-wider text-foreground">SDVOSB</div>
              <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Service-Disabled Veteran-Owned Small Business</div>
            </div>
          </div>
        </div>

        <p className="text-sm text-muted-foreground font-medium text-center md:text-left" data-testid="text-partnership">
          <span className="text-foreground">Guardian Posse™</span>
          <span className="mx-1.5 text-primary">&times;</span>
          <span className="text-foreground">Ark-Tos Cybersecurity</span>
          <span className="ml-2 text-muted-foreground font-light">&middot; A partnership</span>
        </p>

        <p className="text-sm text-muted-foreground font-light text-center md:text-left">
          A product in the Verified AI Systems family. &copy; {new Date().getFullYear()} Guardian Posse, LLC &middot; <a href="/" className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors" data-testid="link-kojie-works">kojie.works</a>
          <br className="hidden md:block" />
          Verified Legal AI is a demonstration of a verification methodology. It is not a law firm and does not provide legal advice.
        </p>
      </div>
    </footer>
  );
}
