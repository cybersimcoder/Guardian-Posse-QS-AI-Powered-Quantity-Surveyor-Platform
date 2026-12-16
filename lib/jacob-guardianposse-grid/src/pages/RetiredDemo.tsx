import { Link } from "wouter";
import { PageMeta } from "@/components/PageMeta";

export default function RetiredDemo() {
  return <main id="grid-main" className="gp-qs-brand gw-stage mx-auto max-w-3xl px-6 py-16" data-testid="page-retired-demo">
    <PageMeta title="Demonstration retired — Guardian Posse Grid"
      description="This synthetic demonstration is no longer available in Grid. Existing evidence and operator workflows are preserved." />
    <p className="text-sm uppercase tracking-widest text-primary">Guardian Posse Grid</p>
    <h1 className="mt-4 text-4xl gw-display">This demonstration has been retired.</h1>
    <p className="mt-6 text-base leading-relaxed text-muted-foreground">
      This bookmark previously opened a synthetic demonstration, not a live
      fleet or a verified deployment. It is no longer part of Grid.
      No device, historical receipt or installation record was deleted.
    </p>
    <p className="mt-4 text-base leading-relaxed text-muted-foreground">
      Use the operational workspace for installation, enrolled nodes and evidence.
      Existing sign-in and operator permissions still apply.
    </p>
    <nav aria-label="Retired demonstration alternatives" className="mt-8 flex flex-wrap gap-4">
      <Link href="/" className="gp-btn gp-btn-primary">Grid workspace</Link>
      <Link href="/pi-fleet" className="gp-btn gp-btn-quiet">Pi Fleet</Link>
      <Link href="/installer-pi" className="gp-btn gp-btn-quiet">Installation</Link>
    </nav>
  </main>;
}
