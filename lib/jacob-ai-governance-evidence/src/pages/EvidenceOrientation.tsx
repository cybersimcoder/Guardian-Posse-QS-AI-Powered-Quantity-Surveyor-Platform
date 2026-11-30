import { Link } from 'wouter';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useSessionScope } from '@/lib/cyberSourcesApi';
import { WORKFLOW_STEPS } from '@/lib/evidenceRoutes';
import CollectionDirectory from '@/components/CollectionDirectory';
import RouteGuide from '@/components/RouteGuide';

/** Public orientation. Shows no private counts, filenames, tenants or receipts. */
export default function EvidenceOrientation() {
  const signedIn = useSessionScope() !== 'anonymous';
  return (
    <main className="min-h-[100dvh] bg-background pt-16 pb-20 text-foreground">
      <header className="evidence-masthead border-b border-border">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
          <p className="text-xs font-mono uppercase tracking-widest text-primary">Guardian Posse · Evidence</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
            Collect real evidence. See exactly what is still unreviewed.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            A confidential workbench for operators preparing CMMC Level 2 evidence. Collected is not verified,
            verified is not accepted, and nothing here is a certification.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/evidence/workspace" data-testid="link-open-workspace"
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              <LockKeyhole aria-hidden="true" className="size-4" /> {signedIn ? 'Open private workspace' : 'Sign in to your workspace'}
            </Link>
            <Link href="/platform-readiness" data-testid="link-platform-readiness"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-5 text-sm font-semibold hover:bg-card">
              Platform readiness guidance <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-14 px-4 pt-10 sm:px-8">
        <RouteGuide path="/evidence" />

        <section aria-labelledby="steps-heading">
          <h2 id="steps-heading" className="text-xl font-semibold tracking-tight">The private path, in five steps</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each step runs only after sign-in, inside one project you own or were delegated.</p>
          <ol className="mt-6 grid gap-px overflow-hidden rounded-xl border border-card-border bg-border md:grid-cols-5">
            {WORKFLOW_STEPS.map(step => (
              <li key={step.id} className="bg-card p-5" data-testid={`step-orientation-${step.id}`}>
                <span className="font-mono text-3xl font-semibold text-primary/70">{String(step.number).padStart(2, '0')}</span>
                <h3 className="mt-2 font-semibold">{step.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{step.plain}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="sample-heading" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <h2 id="sample-heading" className="text-xl font-semibold tracking-tight">What a scoped record looks like</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              This is an illustrative sample, not anyone's data. After sign-in you see only records for the project you select,
              and counts appear only once the server confirms them for that scope.
            </p>
          </div>
          <figure className="rounded-xl border border-dashed border-amber-500/40 bg-card p-5 font-mono text-xs" data-testid="sample-record">
            <figcaption className="mb-3 text-[10px] uppercase tracking-widest text-amber-300">Illustrative sample</figcaption>
            <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-y-1.5 text-muted-foreground">
              <dt>file</dt><dd className="text-foreground">access-review-example.pdf</dd>
              <dt>sha-256</dt><dd className="truncate">3f9a…e1c4 (sample)</dd>
              <dt>objective</dt><dd>AC.L2-3.1.1[a] suggested</dd>
              <dt>verified</dt><dd>digest re-checked</dd>
              <dt>review</dt><dd className="text-amber-300">pending independent reviewer</dd>
            </dl>
          </figure>
        </section>

        <section aria-labelledby="methods-heading">
          <h2 id="methods-heading" className="text-xl font-semibold tracking-tight">Supported collection methods</h2>
          <p className="mt-1 text-sm text-muted-foreground">Unavailable sources are listed with their gap and a manual alternative.</p>
          <div className="mt-5"><CollectionDirectory /></div>
        </section>

        <section className="rounded-xl border-l-2 border-amber-500 bg-card p-5 text-sm leading-relaxed text-muted-foreground" data-testid="cui-admission-notice">
          <h2 className="font-semibold text-foreground">Confidential business evidence is not CUI</h2>
          <p className="mt-2">
            Do not upload Controlled Unclassified Information to an environment that has not been explicitly approved for it under a
            signed agreement. A VPN, encryption, a cloud provider label or a successful upload does not establish FedRAMP or CMMC authorization.
          </p>
        </section>
      </div>
    </main>
  );
}
