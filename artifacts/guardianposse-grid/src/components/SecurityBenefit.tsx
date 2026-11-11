import { Shield, Zap, Lock, Database } from 'lucide-react';

export function SecurityBenefit() {
  return (
    <section className="py-12 bg-card border-y border-border">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          
          <div>
            <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
              <Shield className="w-4 h-4" /> Zero-Cost Obfuscation
            </div>
            <h2 className="text-3xl md:text-5xl font-bold mb-6">Inherent Quantum Resistance.</h2>
            <p className="text-muted-foreground text-lg mb-4 leading-relaxed">
              Guardian Posse compression isn't just about bandwidth. Because data is replaced by abstract codewords from a pre-trained codebook, the transmitted payload appears as random noise to anyone without the exact codebook.
            </p>
            <p className="text-muted-foreground text-sm mb-8 leading-relaxed font-mono">
              The newer <em className="text-foreground/90 not-italic">asymmetric dual-codebook</em> architecture
              (<a href="https://patents.google.com/patent/US12407364B2/en" target="_blank" rel="noreferrer" className="text-primary hover:underline">US&nbsp;12,407,364&nbsp;B2</a>,
              {' '}<a href="https://patents.google.com/patent/US12566548B2/en" target="_blank" rel="noreferrer" className="text-primary hover:underline">US&nbsp;12,566,548&nbsp;B2</a>)
              splits the encoder and decoder codebooks so an attacker who compromises the edge
              device still cannot reverse the wire payload — the encoding side is, by design,
              insufficient to decode.
            </p>
            <ul className="space-y-4">
              {[
                "Operates seamlessly beneath standard TLS/IPsec — defense-in-depth, not a replacement.",
                "Stateless per-packet execution — no key rotation, no streaming-cipher resync cost.",
                "No factorable algebraic structure on the wire — immune to harvest-now-decrypt-later quantum attacks.",
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <div className="mt-1 bg-primary/20 p-1 rounded">
                    <Lock className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-foreground">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <div className="absolute inset-0 bg-gradient-to-r from-background to-transparent z-10" />
            <div className="border border-border bg-background/50 rounded-lg p-8 font-mono text-sm overflow-hidden h-[400px] flex flex-col">
              <div className="text-muted-foreground mb-4 border-b border-border pb-2">Intercepted Payload Analysis</div>
              <div className="flex-1 opacity-50 break-all text-xs leading-tight text-primary/92">
                {Array.from({ length: 40 }).map((_, i) => (
                  <span key={i}>
                    {Math.random().toString(36).substring(2, 15)} 
                    {Math.random().toString(36).substring(2, 15)} 
                  </span>
                ))}
              </div>
              <div className="absolute bottom-8 right-8 bg-destructive/10 text-destructive border border-destructive px-4 py-2 rounded shadow-2xl backdrop-blur">
                WARNING: CODEBOOK NOT FOUND
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
