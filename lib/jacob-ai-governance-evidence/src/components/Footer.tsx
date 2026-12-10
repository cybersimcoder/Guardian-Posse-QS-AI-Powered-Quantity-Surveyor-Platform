export default function Footer() {
  return (
    <footer className="border-t border-border/50 bg-card/30 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-3">Guardian Posse®</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Wrapper-agnostic cryptographic governance for AI inference across any runtime, hardware, or regulatory regime.
            </p>
          </div>
          
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-3">IP Primitives</h3>
            <ul className="space-y-2 text-xs text-muted-foreground font-mono">
              <li>CRTA-CR · Runtime Telemetry</li>
              <li>MIA-CR · Model Identity</li>
              <li>IAR-CR · Authorization</li>
              <li>ACL-CR · Access Control</li>
            </ul>
          </div>
          
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-3">Legal</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Not FDA-cleared. Not a medical device. Not a substitute for clinical judgment or legal counsel. This is a governance evidence framework.
            </p>
          </div>
        </div>
        
        <div className="mt-8 pt-8 border-t border-border/30">
          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} Guardian Posse. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
