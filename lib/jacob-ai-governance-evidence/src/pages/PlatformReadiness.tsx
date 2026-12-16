import { READINESS_AREAS } from '@/lib/evidenceRoutes';
import RouteGuide from '@/components/RouteGuide';

export const CMMC_BASELINE_SOURCE = 'https://dodcio.defense.gov/CMMC/About/';

/** Operator-side guidance for a named deployment boundary. Contains no customer records. */
export default function PlatformReadiness() {
  return (
    <main className="min-h-[100dvh] bg-background pt-16 pb-20 text-foreground">
      <header className="evidence-masthead border-b border-border">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8">
          <p className="text-xs font-mono uppercase tracking-widest text-primary">Platform readiness · guidance only</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">What the platform operator must prove</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Evidence the operator owes for a named deployment boundary, kept separate from customer assessment records.
            This platform has not been qualified or authorized; confidentiality controls are still being verified.
          </p>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-8 px-4 pt-8 sm:px-8">
        <RouteGuide path="/platform-readiness" />
        <section className="rounded-xl border border-card-border bg-card p-5 text-sm leading-relaxed text-muted-foreground" data-testid="text-baseline">
          <h2 className="font-semibold text-foreground">Baseline</h2>
          <p className="mt-2">
            CMMC Level 2 maps to the 110 security requirements of NIST SP 800-171 Revision 2, per the DoD CIO program page{' '}
            <a href={CMMC_BASELINE_SOURCE} target="_blank" rel="noreferrer" className="text-primary underline" data-testid="link-baseline-source">{CMMC_BASELINE_SOURCE}</a>.
            This guidance stays on that baseline. Policies and mapped logs alone do not establish MET; each objective needs examine, interview or test evidence and a reviewer decision.
          </p>
        </section>
        <div className="overflow-x-auto rounded-xl border border-card-border">
          <table className="w-full min-w-[48rem] text-left text-xs">
            <thead className="bg-card text-[10px] font-mono uppercase tracking-widest text-primary">
              <tr><th className="p-3">Area</th><th className="p-3">Families</th><th className="p-3">Requested artifacts</th><th className="p-3">Method</th><th className="p-3">Responsible</th><th className="p-3">Freshness</th><th className="p-3">Reviewer decision</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {READINESS_AREAS.map(a => (
                <tr key={a.id} data-testid={`row-readiness-${a.id}`} className="align-top">
                  <td className="p-3 font-semibold text-foreground">{a.area}</td>
                  <td className="p-3 font-mono text-muted-foreground">{a.families.join(', ')}</td>
                  <td className="p-3 text-muted-foreground">{a.artifacts}</td>
                  <td className="p-3 text-muted-foreground">{a.method}</td>
                  <td className="p-3">{a.responsibility}</td>
                  <td className="p-3 text-muted-foreground">{a.freshness}</td>
                  <td className="p-3 text-amber-300">Pending</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Physical-source access and independent assessment remain pending until performed. Do not upload CUI to an environment not explicitly approved for it.</p>
      </div>
    </main>
  );
}
