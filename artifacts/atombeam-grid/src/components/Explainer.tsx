import { Cpu, Network, Zap } from 'lucide-react';
import { LatencyPath } from './LatencyPath';

export function Explainer() {
  return (
    <section className="py-12 bg-background scroll-mt-20" id="how-it-works">
      <div className="container mx-auto px-6 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          
          <div>
            <h2 className="text-3xl md:text-5xl font-bold mb-6">Not Compression.<br />Nucleus Compression.</h2>
            <p className="text-muted-foreground text-lg mb-6 leading-relaxed">
              Standard compression algorithms (gzip, zlib) require large data blocks to find redundancies, making them useless for the small, frequent payloads of IoT and smart grid telemetry.
            </p>
            <p className="text-muted-foreground text-lg mb-6 leading-relaxed">
              Guardian Posse's USPTO-issued approach pre-trains a <em className="text-foreground/90 not-italic font-medium">codebook</em> on your
              specific payload structures. At runtime the encoder replaces 64 / 128 / 200-bit
              <em className="text-foreground/90 not-italic font-medium"> sourceblocks</em> with 3 – 10-bit <em className="text-foreground/90 not-italic font-medium">codewords</em>;
              the decoder restores them by reverse lookup.
            </p>
            <p className="text-muted-foreground text-sm mb-8 leading-relaxed font-mono">
              Never-seen payloads are handled by a mismatch-probability fallback covered by
              <a href="https://patents.google.com/patent/US11687241B2/en" target="_blank" rel="noreferrer" className="text-primary hover:underline ml-1">US&nbsp;11,687,241&nbsp;B2</a> —
              so the wire format never falls back to "raw bytes" silently.
            </p>

            <div className="space-y-6 mt-12">
              {[
                { icon: Cpu, title: "Silicon IP or Software", desc: "Runs in ~1 ms on low-end microcontrollers; embeddable directly in SoC (silicon IP licensed for new designs). PCM-I–XII pipeline — GCQ, APWR, TRP — runs on the same host today." },
                { icon: Zap, title: "Stateless Per-Packet Execution", desc: "No cross-packet state — a dropped packet does not corrupt subsequent decodes. No session handshake. VeriGate's CRTA chain closes independently at each session boundary." },
                { icon: Network, title: "Bit-Exact Reconstruction + Receipted", desc: "Lossless by default. Mismatch codewords (US 11,687,241 B2) cover anything the codebook hasn't seen before. Every decoded frame leaves a tamper-evident attestation receipt." },
              ].map((feature, i) => (
                <div key={i} className="flex gap-4">
                  <div className="shrink-0 mt-1">
                    <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <feature.icon className="w-5 h-5 text-primary" />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground mb-1">{feature.title}</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed">{feature.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <LatencyPath />

        </div>
      </div>
    </section>
  );
}
