import { Link } from 'wouter';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { useSessionScope } from '@/lib/cyberSourcesApi';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';
import { useCollectionArtifacts, useCollectionProjects } from '@/pages/NuclearCompliance/api';
import { WORKFLOW_STEPS, countLabel, countState, type CountState } from '@/lib/evidenceRoutes';
import CollectionDirectory from '@/components/CollectionDirectory';
import RouteGuide from '@/components/RouteGuide';

interface ArtifactSummary { total?: number; accepted?: number; suggested?: number; stale?: number }
interface ArtifactRow { createdAt?: string; uploadedAt?: string }

function Metric({ label, note, state, testId }: { label: string; note: string; state: CountState; testId: string }) {
  const muted = state.kind !== 'value';
  return (
    <div className="bg-card p-4">
      <p className={`font-mono text-2xl font-semibold ${muted ? 'text-muted-foreground' : 'text-foreground'}`} data-testid={testId}>{countLabel(state)}</p>
      <p className="mt-1 text-xs font-semibold">{label}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{note}</p>
    </div>
  );
}

/** Private five-step workspace. Counts appear only after a successful scoped query. */
export default function EvidenceWorkspace() {
  const scope = useSessionScope();
  const signedIn = scope !== 'anonymous';
  const projectsQuery = useCollectionProjects();
  const projects: { id: number; name: string }[] | undefined =
    Array.isArray(projectsQuery.data) ? projectsQuery.data : projectsQuery.data?.projects;
  const { projectId, select, restoredDenied } = useEvidenceProjectScope(projectsQuery.isError ? undefined : projects);
  const selected = projects?.find(p => p.id === projectId);
  const authorizedProjectId = !projectsQuery.isError && selected ? projectId : null;
  const artifacts = useCollectionArtifacts(authorizedProjectId);
  const summary: ArtifactSummary | undefined = artifacts.data?.summary;
  const rows: ArtifactRow[] = Array.isArray(artifacts.data?.artifacts) ? artifacts.data.artifacts : [];
  const lastCapture = rows.map(r => r.createdAt ?? r.uploadedAt).filter(Boolean).sort().at(-1) ?? null;
  const base = { signedIn, scoped: authorizedProjectId !== null, isLoading: artifacts.isLoading, error: artifacts.error };

  return (
    <main className="min-h-[100dvh] bg-background pt-16 pb-20 text-foreground">
      <header className="evidence-masthead border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:items-end">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-primary">Private evidence workspace</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              {selected ? selected.name : 'Choose an authorized project'}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Review retained records for your selected project. Access is checked by the server.
              Confidential deployment qualification is not complete; do not upload CUI here.
            </p>
          </div>
          <div className="rounded-xl border border-card-border bg-card p-4">
            <label className="block text-sm font-medium">Project
              <select data-testid="select-workspace-project" value={projectId ?? ''} disabled={!projects || projectsQuery.isError}
                onChange={e => select(e.target.value ? Number(e.target.value) : null)}
                className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60">
                <option value="">Select project</option>
                {(projects ?? []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            {projectsQuery.isLoading && <p role="status" className="mt-2 text-xs text-muted-foreground">Loading authorized projects</p>}
            {projectsQuery.isError && <p role="alert" className="mt-2 text-xs text-amber-300">Projects could not be loaded. <button data-testid="button-retry-projects" className="underline" onClick={() => void projectsQuery.refetch()}>Retry</button></p>}
            {projects && projects.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No authorized projects. Create or request a project in Guardian QS, then return here. <a href="/dashboard" className="text-primary underline" data-testid="link-setup-project">Open Guardian QS projects</a></p>}
            {restoredDenied && <p role="alert" className="mt-2 text-xs text-amber-300">Your previously selected project is no longer authorized for this account.</p>}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-10 px-4 pt-8 sm:px-8">
        <RouteGuide path="/evidence/workspace" />

        <section aria-labelledby="inv-heading">
          <div className="flex items-end justify-between gap-3">
            <h2 id="inv-heading" className="text-lg font-semibold">Retained inventory for this scope</h2>
            {authorizedProjectId !== null && <button data-testid="button-refresh-inventory" onClick={() => void artifacts.refetch()}
              className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs hover:bg-card"><RefreshCw className="size-3.5" aria-hidden="true" /> Refresh</button>}
          </div>
          {artifacts.error && <p role="alert" className="mt-2 text-xs text-amber-300">{artifacts.error instanceof Error ? artifacts.error.message : 'Inventory unavailable.'}</p>}
          <div className="mt-4 grid gap-px overflow-hidden rounded-xl border border-card-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            <Metric testId="count-artifacts" label="Retained files and receipts" note="Stored bytes with digests. Not a measure of compliance." state={countState({ ...base, value: summary?.total })} />
            <Metric testId="count-pending" label="Mappings pending review" note="Suggested links nobody has independently decided." state={countState({ ...base, value: summary?.suggested })} />
            <Metric testId="count-reviewed" label="Reviewer-accepted mappings" note="Accepted links, not assessed MET results." state={countState({ ...base, value: summary?.accepted })} />
            <Metric testId="count-stale" label="Without an accepted mapping" note="Legacy summary field; not a freshness measurement. Review source dates separately." state={countState({ ...base, value: summary?.stale })} />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Assessed results come only from an assessment record in step 4; this workspace does not compute a score.</p>
        </section>

        <section aria-labelledby="steps-heading">
          <h2 id="steps-heading" className="text-lg font-semibold">Five steps</h2>
          <ol className="mt-4 space-y-px overflow-hidden rounded-xl border border-card-border bg-border">
            {WORKFLOW_STEPS.map(step => (
              <li key={step.id} className="grid gap-3 bg-card p-4 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:items-center" data-testid={`step-workspace-${step.id}`}>
                <span className="font-mono text-xl font-semibold text-primary">{String(step.number).padStart(2, '0')}</span>
                <div><p className="font-semibold">{step.title}</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.plain}</p></div>
                <Link href={step.href} data-testid={`link-step-${step.id}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-primary/40 px-3 text-xs font-semibold text-primary hover:bg-primary/10">
                  {step.action} <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="dir-heading">
          <h2 id="dir-heading" className="text-lg font-semibold">Collection directory</h2>
          <p className="mt-1 text-xs text-muted-foreground">Selecting a project never runs a collector.</p>
          <div className="mt-4"><CollectionDirectory lastCapture={authorizedProjectId !== null && artifacts.isSuccess && !artifacts.error ? lastCapture : null} /></div>
        </section>
      </div>
    </main>
  );
}
