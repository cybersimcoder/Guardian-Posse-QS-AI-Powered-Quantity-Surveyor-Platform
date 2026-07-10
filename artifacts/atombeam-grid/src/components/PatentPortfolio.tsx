import { motion } from 'framer-motion';
import { FileText, ShieldCheck, Cpu, ExternalLink } from 'lucide-react';

type PatentRow = { id: string; title: string; granted: string; gist: string };
type Family = {
  icon: typeof FileText;
  name: string;
  thesis: string;
  patents: PatentRow[];
};

const FAMILIES: Family[] = [
  {
    icon: FileText,
    name: 'Core Codebook & Compaction',
    thesis:
      'The foundational family. Trains a codebook from a representative sample, replaces sourceblocks (64 / 128 / 200 bits) with codewords (3 – 10 bits), and reconstructs bit-exact at the decoder.',
    patents: [
      { id: 'US11232076B2', title: 'Bandwidth-efficient cryptographic data transfer', granted: 'Jan 2022', gist: 'Reference codebook + encryption layering' },
      { id: 'US11422978B2', title: 'Storage / transfer / sync with model training',  granted: 'Aug 2022', gist: 'Auto-retraining from statistical analysis' },
      { id: 'US11424760B2', title: 'Data compaction & security (extended)',           granted: 'Aug 2022', gist: 'Sourceblocks + behavior codebook + asymmetric decode' },
      { id: 'US11700013B2', title: 'Data compaction & security (extended)',           granted: 'Jul 2023', gist: 'Encoder / decoder sourceblock-codeword architecture' },
      { id: 'US11687241B2', title: 'Compaction with mismatch probability estimation', granted: 'Jun 2023', gist: 'Mismatch codeword insertion + entropy encoding' },
    ],
  },
  {
    icon: ShieldCheck,
    name: 'Asymmetric Compression & Security',
    thesis:
      'Newer security family — splits the codebook so the encoder cannot fully decode its own output. This is the mechanism behind ciphertext-like wire payloads and harvest-now-decrypt-later resistance.',
    patents: [
      { id: 'US12407364B2', title: 'Compression / encryption with asymmetric codebooks', granted: 'Sep 2025', gist: 'Asymmetric obfuscation + ML-generated codebooks' },
      { id: 'US12566548B2', title: 'Asymmetric data compression with dual codebooks',    granted: 'Mar 2026', gist: 'Behavior codebook / data codebook separation' },
    ],
  },
  {
    icon: Cpu,
    name: 'Neural Network Compression',
    thesis:
      'The forward path — VQ-VAE, LSTM temporal modeling, and split edge/cloud inference. Adds adaptive lossy modes for high-rate streams (video / sensor arrays) where bit-exact is not required.',
    patents: [
      { id: 'US12199643B1',    title: 'Controllable lossy compression (joint learning)', granted: 'Jan 2025', gist: 'VQ-VAE encoder + LSTM temporal modeling' },
      { id: 'US12375101B1',    title: 'Distributed adaptive NN-based compression',       granted: 'Jul 2025', gist: 'Edge / cloud split, lightweight edge encoder' },
      { id: 'US20250254024A1', title: 'Adaptive video compression w/ enhanced restoration', granted: 'Pub. Aug 2025', gist: 'VAE spanning edge / cloud' },
      { id: 'US20250291485A1', title: 'Full binary tree codebooks with minimal resources',  granted: 'Pub. Sep 2025', gist: 'Sorted-probability codebook generation' },
    ],
  },
];

function patentLink(id: string) {
  return `https://patents.google.com/patent/${id}/en`;
}

export function PatentPortfolio() {
  return (
    <section id="patents" className="py-12 bg-background border-t border-border relative overflow-hidden scroll-mt-20">
      <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />

      <div className="container mx-auto px-6 max-w-6xl relative z-10">
        <div className="mb-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-widest mb-6">
              <FileText className="w-4 h-4" /> AtomBeam Patent Estate
            </div>
            <h2 className="text-3xl md:text-5xl font-bold mb-4">
              Defensible by patent,<br/>not by trade secret.
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed">
              The compaction technology underlying NeurPac is licensed from{" "}
              <strong className="text-foreground">AtomBeam</strong>, a trusted Guardian Posse
              partner, and is protected by AtomBeam's USPTO-issued patent estate spanning the
              codebook architecture, asymmetric security, and neural-network compression.
              Utilities and federal customers can review the prosecution history before
              integration — no black-box claims.
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            {[
              { n: '≈ 70',  l: 'Issued US patents' },
              { n: '110+',  l: 'Applications pending' },
              { n: '4',     l: 'Active patent families' },
            ].map((s) => (
              <div key={s.l} className="border border-border bg-card/50 rounded-lg p-4 text-center">
                <div className="font-mono text-2xl text-primary font-bold leading-none mb-2">{s.n}</div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground leading-tight">{s.l}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {FAMILIES.map((fam, idx) => (
            <motion.div
              key={fam.name}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.08 }}
              className="border border-border bg-card/40 rounded-xl p-6 md:p-8"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <fam.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      Family {String(idx + 1).padStart(2, '0')}
                    </div>
                  </div>
                  <h3 className="text-xl md:text-2xl font-bold mb-3 leading-tight">{fam.name}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{fam.thesis}</p>
                </div>

                <div className="lg:col-span-8">
                  <div className="grid grid-cols-1 gap-2">
                    {fam.patents.map((p) => (
                      <a
                        key={p.id}
                        href={patentLink(p.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="grid grid-cols-12 gap-3 items-center px-4 py-3 rounded-md border border-border bg-background hover:border-primary/40 hover:bg-primary/[0.03] transition-colors group"
                      >
                        <div className="col-span-12 md:col-span-3 font-mono text-xs text-primary inline-flex items-center gap-1.5">
                          {p.id}
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-70 transition-opacity" />
                        </div>
                        <div className="col-span-12 md:col-span-6 text-sm text-foreground leading-snug">
                          {p.title}
                        </div>
                        <div className="col-span-8 md:col-span-2 text-xs font-mono text-muted-foreground uppercase tracking-wider">
                          {p.granted}
                        </div>
                        <div className="col-span-4 md:col-span-1" />
                        <div className="col-span-12 md:col-start-4 md:col-span-9 text-xs text-muted-foreground -mt-1">
                          {p.gist}
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <p className="mt-8 text-xs font-mono text-muted-foreground leading-relaxed max-w-3xl">
          Patent numbers above are public USPTO records owned by AtomBeam and licensed to
          Guardian Posse. Click any row to open the full specification on Google Patents —
          including claims, drawings, and file wrapper links — for legal or technical review.
        </p>

        <div className="mt-6 border border-border bg-card/40 rounded-lg p-5 max-w-3xl">
          <p className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">A note on intent.</strong> We are not claiming
            ownership of AtomBeam's patent estate, and nothing here asserts a right to practice
            it outside the license Guardian Posse holds. This page exists to demonstrate — in
            the open, with real code and cited prosecution history — what becomes possible when
            proven compaction IP is paired with independent, re-derivable verification. The goal
            is capability demonstration and public value, not circumvention: showing utilities,
            regulators, and federal partners a working, auditable path toward more resilient
            infrastructure for the country. We believe software built this way can meaningfully
            improve how the nation's critical systems are protected.
          </p>
        </div>
      </div>
    </section>
  );
}
