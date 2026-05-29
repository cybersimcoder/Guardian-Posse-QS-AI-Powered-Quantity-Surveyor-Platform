export default function Footer() {
  return (
    <footer className="py-12 border-t border-border bg-background">
      <div className="container mx-auto px-4 md:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-muted-foreground/20 rounded-sm" />
          <span className="font-serif font-medium text-muted-foreground">Verified Legal AI</span>
        </div>
        
        <p className="text-sm text-muted-foreground font-light text-center md:text-right">
          A product in the Verified AI Systems family.<br className="hidden md:block"/>
          &copy; {new Date().getFullYear()} Guardian Posse, LLC &middot; <a href="/" className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors" data-testid="link-kojie-works">kojie.works</a>
        </p>
      </div>
    </footer>
  );
}
