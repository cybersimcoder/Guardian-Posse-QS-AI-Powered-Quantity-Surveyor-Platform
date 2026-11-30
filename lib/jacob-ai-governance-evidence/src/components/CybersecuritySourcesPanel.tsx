import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { AlertTriangle, Database, FileText, ClipboardList, RefreshCw, Lock, ChevronRight } from 'lucide-react';
import { cyberKeys, describeSourceError, fetchCyberSources, SOURCES_POLL_MS, useSessionScope } from '@/lib/cyberSourcesApi';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';

interface Props {
  /** Bump to force a canonical refresh (e.g. after Quick Capture). */
  refreshSignal?: number;
  /** Dashboard owns the scope; never maintain a second independent selector. */
  selection?: { projectId: number; pilotId: number | null };
}

function shortHash(h: string) { return h.length > 12 ? `${h.slice(0, 12)}...` : h; }

export function CybersecuritySourcesPanel({ refreshSignal = 0, selection }: Props) {
  const scope = useSessionScope();
  const inventory = useQuery({
    queryKey: cyberKeys.sources(scope, null, null),
    queryFn: ({ signal }) => fetchCyberSources(null, null, signal),
    enabled: !selection && scope !== 'anonymous',
    refetchInterval: SOURCES_POLL_MS,
    retry: false,
  });
  const shared = useEvidenceProjectScope(inventory.isError ? undefined : inventory.data?.projects);
  const setProjectId = shared.select;
  const [localPilotId, setPilotId] = useState<number | null>(null);
  const projectId = selection ? selection.projectId : shared.projectId;
  const pilotId = selection ? selection.pilotId : localPilotId;

  // Identity change clears selection; pending results are keyed by scope and discarded.
  useEffect(() => { setPilotId(null); }, [scope, projectId]);

  const q = useQuery({
    queryKey: cyberKeys.sources(scope, projectId, pilotId),
    queryFn: ({ signal }) => fetchCyberSources(projectId, pilotId, signal),
    enabled: scope !== 'anonymous',
    refetchInterval: SOURCES_POLL_MS,
    retry: (n, err) => ![401, 403, 400, 404].includes((err as { status?: number })?.status ?? 0) && n < 2,
  });
  const { refetch } = q;
  useEffect(() => { if (refreshSignal > 0) void refetch(); }, [refreshSignal, refetch]);

  if (scope === 'anonymous') {
    return (
      <section data-testid="sources-signed-out" className="rounded-xl border border-border/40 bg-card/30 p-6 text-center">
        <Lock className="w-6 h-6 mx-auto text-muted-foreground/50" />
        <p className="mt-3 text-sm text-foreground">Sign in to see your authorized cybersecurity source inventory.</p>
        <p className="mt-1 text-xs text-muted-foreground">No project-scoped artifacts or POA&Ms are shown without a verified session.</p>
      </section>
    );
  }

  const data = q.data;
  // Only trust a response that matches the requested scope.
  const scoped = data && data.selection.projectId === projectId && (projectId === null || data.selection.pilotId === pilotId) ? data : null;
  const pilots = (data?.pilots ?? []).filter(p => p.projectId === projectId);
  const partial = !!scoped && (scoped.sourceErrors.length > 0 || scoped.truncated);

  return (
    <section data-testid="panel-cyber-sources" className="flex flex-col rounded-xl border border-border/40 bg-card/30 overflow-hidden min-h-[600px]">
      <header className="px-4 py-3 border-b border-border/30 flex items-center gap-3 flex-wrap">
        <Database className="w-4 h-4 text-primary shrink-0" />
        <span className="text-sm font-semibold">Cybersecurity sources</span>
        <span className="text-[10px] font-mono text-muted-foreground">authorized inventory</span>
        {q.dataUpdatedAt > 0 && <span className="text-[10px] text-muted-foreground">Last read {new Date(q.dataUpdatedAt).toLocaleTimeString()} · refreshes every 30s</span>}
        <button data-testid="button-refresh-sources" onClick={() => void q.refetch()} title="Refresh inventory"
          className="ml-auto p-1.5 text-muted-foreground border border-border/50 rounded hover:bg-muted/40 transition-all">
          <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {!selection && <div className="px-3 py-2 border-b border-border/20 flex flex-wrap gap-2">
        <select aria-label="Source project" data-testid="select-source-project" value={projectId ?? ''}
          onChange={e => { setProjectId(e.target.value ? Number(e.target.value) : null); setPilotId(null); }}
          className="flex-1 min-w-[140px] px-2 py-1.5 text-xs bg-white/5 border border-border/30 rounded focus:outline-none">
          <option value="">Select project</option>
          {(data?.projects ?? []).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <select aria-label="Source pilot" data-testid="select-source-pilot" value={pilotId ?? ''} disabled={projectId === null}
          onChange={e => setPilotId(e.target.value ? Number(e.target.value) : null)}
          className="flex-1 min-w-[140px] px-2 py-1.5 text-xs bg-white/5 border border-border/30 rounded focus:outline-none disabled:opacity-50">
          <option value="">All pilots in project</option>
          {pilots.map(p => <option key={p.id} value={p.id}>{p.systemName}{p.active ? '' : ' (inactive)'}</option>)}
        </select>
      </div>}

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
        {q.isLoading && (
          <div data-testid="sources-loading" className="space-y-2">
            {[0, 1, 2].map(i => <div key={i} className="h-10 rounded bg-white/5 animate-pulse" />)}
          </div>
        )}

        {q.isError && (
          <div role="alert" data-testid="sources-error" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
            <p>{describeSourceError(q.error)}</p>
            <button onClick={() => void q.refetch()} className="mt-2 underline">Retry</button>
          </div>
        )}

        {data && !q.isError && (data.projects.length === 0 ? (
          <div data-testid="sources-no-projects" className="text-center py-8 text-xs text-muted-foreground">
            <p className="text-sm text-foreground">No authorized projects yet.</p>
            <p className="mt-1">Create a project in Guardian QS, then add an assessment pilot on the dashboard.</p>
            <a href="/projects" data-testid="link-create-qs-project" className="inline-flex items-center gap-1 mt-3 text-primary hover:underline font-mono">Open QS projects <ChevronRight className="w-3 h-3" /></a>
          </div>
        ) : scoped ? (
          <>
            <p data-testid="sources-scope-note" className="text-[11px] text-muted-foreground">
              {projectId === null
                ? 'No project selected: showing your own uploads and artifacts from projects you own. Select a project to see its full inventory.'
                : pilotId === null
                  ? 'Project-wide artifacts and all POA&Ms for this project.'
                  : 'Artifacts remain project-wide; only the POA&M list is filtered to the selected pilot.'}
            </p>
            <div data-testid="text-collection-coverage" className="rounded-lg border border-border/30 bg-white/[0.02] p-3">
              <p className="text-[10px] uppercase tracking-wider font-mono text-muted-foreground">Collection coverage</p>
              <p className="mt-1 font-mono text-lg">
                {scoped.collectedControls === null ? 'Not available' : `${scoped.collectedControls} / ${scoped.baselineControls}`}
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                Controls with at least one linked collected artifact. Collection is not assessment and is not certification.
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                {scoped.artifacts === null ? 'Artifact count unavailable' : `${scoped.artifacts.length}${scoped.truncated ? '+' : ''} retained artifacts`}
                {' · '}{scoped.poams === null ? 'POA&M count unavailable' : `${scoped.poams.length}${scoped.truncated ? '+' : ''} POA&M records`}
              </p>
            </div>

            {partial && (
              <div role="status" data-testid="sources-partial" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="w-3.5 h-3.5" /> Partial inventory</p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {scoped.sourceErrors.map(e => <li key={e}>{e}</li>)}
                  {scoped.truncated && <li>Results were truncated; not every record is listed.</li>}
                </ul>
              </div>
            )}

            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold mb-2"><FileText className="w-3.5 h-3.5 text-primary" /> Artifacts</h3>
              {scoped.artifacts === null ? (
                <p data-testid="artifacts-unavailable" className="text-xs text-amber-300">Artifact inventory could not be read for this scope.</p>
              ) : scoped.artifacts.length === 0 ? (
                <p data-testid="artifacts-empty" className="text-xs text-muted-foreground">No collected artifacts for this project yet.</p>
              ) : (
                <ul className="divide-y divide-white/5 border border-border/20 rounded">
                  {scoped.artifacts.map(a => (
                    <li key={a.id} data-testid={`row-artifact-${a.id}`} className="px-3 py-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-foreground truncate">{a.filename}</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-muted-foreground">{a.sourceType}</span>
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                        sha256 {shortHash(a.sha256)} · {new Date(a.createdAt).toLocaleString()}
                      </div>
                      {a.links.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {a.links.map(l => <span key={l.controlId + l.state} className="text-[9px] font-mono px-1 rounded border border-primary/20 text-primary/80">{l.controlId} · {l.state}</span>)}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold mb-2"><ClipboardList className="w-3.5 h-3.5 text-amber-400" /> POA&Ms</h3>
              {scoped.poams === null ? (
                <p data-testid="poams-unavailable" className="text-xs text-amber-300">POA&M inventory could not be read for this scope.</p>
              ) : scoped.poams.length === 0 ? (
                <p data-testid="poams-empty" className="text-xs text-muted-foreground">No POA&Ms recorded for this scope.</p>
              ) : (
                <ul className="divide-y divide-white/5 border border-border/20 rounded">
                  {scoped.poams.map(p => (
                    <li key={p.id} data-testid={`row-poam-${p.id}`} className="px-3 py-2 text-xs">
                      <div className="flex items-center gap-2"><span className="font-mono text-primary">{p.controlId}</span><span className="text-[10px] font-mono text-muted-foreground">{p.status}</span></div>
                      <p className="text-muted-foreground mt-0.5">{p.issue}</p>
                      <p className="text-[10px] font-mono text-muted-foreground/70 mt-0.5">{p.owner}{p.dueDate ? ` · due ${p.dueDate}` : ''}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {scoped.limitations.length > 0 && (
              <ul data-testid="sources-limitations" className="text-[10px] text-muted-foreground/70 list-disc pl-4">
                {scoped.limitations.map(l => <li key={l}>{l}</li>)}
              </ul>
            )}

            <div className="flex flex-wrap gap-3 text-xs font-mono">
              <Link href="/cmmc-l2" data-testid="link-collect-cmmc" className="text-primary hover:underline">Collect CMMC L2 evidence</Link>
              <Link href="/nuclear-compliance" data-testid="link-review-pilot" className="text-primary hover:underline">Review pilot scope</Link>
            </div>
          </>
        ) : q.isFetching ? (
          <div className="h-10 rounded bg-white/5 animate-pulse" />
        ) : null)}
      </div>
    </section>
  );
}
