import SiteMeta from "@/components/SiteMeta";
import { Link } from "wouter";
import { NetworkNucleusEvidencePanel } from "@/components/NetworkNucleusEvidencePanel";

const steps = [
  "Mac Hub read-only operational and network observations",
  "API-host Nucleus NC2-LZ77 v2",
  "Exact-byte verification",
  "Encrypted local artifact and owner-scoped audit manifest",
  "Evidence Collection",
];

export default function NetworkNucleus() {
  return (
    <>
      <SiteMeta title="Network → Nucleus Data Path — Guardian Posse™" description="Bounded observation payload compression with retained, verified evidence." />
      <div className="min-h-screen bg-card text-foreground">
        <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
          <header className="space-y-2">
            <h1 className="text-2xl font-cormorant font-semibold tracking-wide">Network → Nucleus Data Path</h1>
            <p className="text-sm text-foreground/50 max-w-3xl">
              This compresses a bounded observation payload. It is not packet interception, all-LAN compression, native field-service acceptance, codebook activation or PCM approval. No router or firewall changes are made.
            </p>
          </header>
          <ol className="grid gap-2 md:grid-cols-5" data-testid="list-data-path">
            {steps.map((s, i) => (
              <li key={s} className="rounded border border-border/60 p-3 text-xs">
                <span className="font-mono text-cyan-400">{i + 1}</span> {s}
              </li>
            ))}
          </ol>
          <NetworkNucleusEvidencePanel mode="setup" />
          <Link href="/evidence-collection-center" className="text-xs underline" data-testid="link-evidence-center">Open Evidence Collection Center</Link>
        </div>
      </div>
    </>
  );
}
