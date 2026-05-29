import { Link } from "wouter";

export default function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2.5" data-testid="link-home">
            <div className="w-4 h-4 bg-primary rounded-sm" />
            <div className="flex flex-col leading-none gap-0.5">
              <span className="font-serif font-semibold text-lg tracking-tight">Verified Legal AI</span>
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
                A Kojie<span className="text-primary">.works</span> system
              </span>
            </div>
          </Link>
        </div>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
          <a href="#thesis" className="hover:text-foreground transition-colors" data-testid="link-nav-thesis">Thesis</a>
          <a href="#architecture" className="hover:text-foreground transition-colors" data-testid="link-nav-architecture">Architecture</a>
          <a href="#verification" className="hover:text-foreground transition-colors" data-testid="link-nav-verification">Verification</a>
        </nav>
        <div>
          <a 
            href="mailto:contact@kojie.works" 
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2"
            data-testid="link-nav-contact"
          >
            Inquire
          </a>
        </div>
      </div>
    </header>
  );
}
