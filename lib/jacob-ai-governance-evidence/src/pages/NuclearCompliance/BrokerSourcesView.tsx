import { useEffect, useState } from 'react';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';
import { useBrokerSources, useProposeEvidence, useReviewProposal, usePendingProposals, useOwnProposals, useQualifyCollection, useCollectionProjects, useCollectionArtifacts, usePilots } from './api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { ShieldCheck, UserCheck } from 'lucide-react';

export function BrokerSourcesView() {
  const { data: sources, isLoading: loadingSources, error: sourcesError, refetch: retrySources } = useBrokerSources();
  const propose = useProposeEvidence();
  const review = useReviewProposal();
  const { toast } = useToast();

  const projects = useCollectionProjects();
  const projectList = Array.isArray(projects.data) ? projects.data : projects.data?.projects ?? [];
  const selection = useEvidenceProjectScope(projects.isError ? undefined : projectList);
  const projectId = selection.projectId === null ? '' : String(selection.projectId);
  const setProjectId = (value: string) => selection.select(value ? Number(value) : null);
  const { data: proposalsData, isLoading: loadingProposals, error: proposalsError, refetch: retryProposals } = usePendingProposals(projectId ? Number(projectId) : null);
  const own = useOwnProposals(projectId ? Number(projectId) : null);
  const artifacts = useCollectionArtifacts(projectId ? Number(projectId) : null);
  const pilots = usePilots(Number(projectId));
  const qualify = useQualifyCollection();
  const [checkedInput, setCheckedInput] = useState('');
  const [pilotSystemId, setPilotSystemId] = useState('');
  const [requirementId, setRequirementId] = useState('');

  const [system, setSystem] = useState('');
  const [asset, setAsset] = useState('');
  const [controlCandidate, setControlCandidate] = useState('');
  const [sourceClass, setSourceClass] = useState('cmmc-collector');
  const [sourceRecord, setSourceRecord] = useState('');
  useEffect(() => {
    setSystem(''); setPilotSystemId(''); setAsset(''); setSourceRecord(''); setRequirementId(''); setCheckedInput('');
    qualify.reset?.();
  }, [projectId, selection.scope]);
  const request = { projectId: Number(projectId), system, asset, controlCandidate, sourceClass, sourceRecord,
    ...(pilotSystemId ? { pilotSystemId: Number(pilotSystemId) } : {}),
    ...(requirementId ? { requirementId: Number(requirementId) } : {}) };
  const requestKey = JSON.stringify(request);
  const currentCheck = checkedInput === requestKey && qualify.data;
  const complete = !!projectId && !!system && !!asset && !!controlCandidate && !!sourceRecord;
  const handleQualify = () => {
    setCheckedInput('');
    qualify.mutate(request, { onSuccess: () => setCheckedInput(requestKey) });
  };

  const handlePropose = () => {
    if (!currentCheck || currentCheck.state !== 'READY_TO_SUBMIT' || Date.now() - Date.parse(currentCheck.checkedAt) > 30_000) {
      toast({ title: 'Check this collection again before submitting', variant: 'destructive' });
      setCheckedInput('');
      return;
    }
    
    propose.mutate(request, {
      onSuccess: () => {
        toast({ title: 'Proposal submitted' });
        setSourceRecord(''); // Clear record to allow another quick submission
        setCheckedInput('');
      },
      onError: (err: any) => toast({ title: 'Proposal failed', description: err.message, variant: 'destructive' })
    });
  };

  const handleReview = (proposalId: string, decision: string) => {
    review.mutate({ proposalId, decision, projectId: Number(projectId) }, {
      onSuccess: () => {
        toast({ title: `Proposal ${decision}` });
      },
      onError: (err: any) => toast({ title: 'Review failed', description: err.message, variant: 'destructive' })
    });
  };

  const proposals = proposalsData?.proposals || [];

  return (
    <div className="flex h-[600px]">
      <div className="w-80 border-r border-border/50 bg-muted/10 overflow-y-auto p-4 space-y-4">
        <h3 className="text-xs font-semibold font-mono uppercase tracking-wider text-muted-foreground">Supported adapters — not source admission</h3>
        {loadingSources ? (
          <div className="animate-pulse text-xs text-muted-foreground">Loading...</div>
        ) : sourcesError ? <p role="alert" className="text-xs text-destructive">{sourcesError.message} <button onClick={() => retrySources()} className="underline">Retry sources</button></p> : (
          <ul className="space-y-1">
            {sources?.priority?.map((src: string) => (
              <li key={src} className="text-sm font-mono p-2 bg-background border border-border/50 rounded flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                {src}
              </li>
            ))}
          </ul>
        )}

        <h3 className="text-xs font-semibold font-mono uppercase tracking-wider text-muted-foreground pt-4 border-t border-border/50">Unsupported</h3>
        {sources?.unsupported?.map((u: any) => (
          <div key={u.sourceClass} className="text-xs p-2 bg-muted rounded border border-border/50">
            <div className="font-mono font-bold">{u.sourceClass}</div>
            <div className="text-[10px] text-destructive mt-1">{u.diagnostic}</div>
          </div>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-8 bg-background">
        <div className="max-w-4xl mx-auto space-y-10">
          
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-bold">Propose Evidence</h3>
              <p className="text-sm text-muted-foreground">Check a retained SpiderClaw collector artifact using the cmmc-collector adapter, then submit its reference for independent review. A collector name is not proof of native execution or source identity. Raw evidence remains with its approved source.</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4 bg-card border border-border/50 p-6 rounded-xl shadow-sm">
              <div className="space-y-2">
                <label htmlFor="projectId" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Authorized project</label>
                <select id="projectId" className="w-full bg-background border rounded p-2 text-sm" value={projectId} onChange={e => {
                  setProjectId(e.target.value); setSystem(''); setPilotSystemId(''); setAsset(''); setSourceRecord(''); setRequirementId(''); setCheckedInput('');
                }}>
                  <option value="">Select an existing project</option>
                  {projectList.map((p: { id: number; name: string }) => <option key={p.id} value={p.id}>{p.name} (#{p.id})</option>)}
                </select>
                {projects.error && <p role="alert" className="text-xs text-destructive">{projects.error.message} <button className="underline" onClick={() => projects.refetch()}>Retry projects</button></p>}
                {projects.isLoading && <p className="text-xs">Loading authorized projects…</p>}
              </div>
              <div className="space-y-2">
                <label htmlFor="system" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">System Name</label>
                <select id="system" className="w-full bg-background border rounded p-2 text-sm" value={pilotSystemId} disabled={!projectId} onChange={e => {
                  setPilotSystemId(e.target.value);
                  setSystem(pilots.data?.pilots?.find((p: { id: number }) => p.id === Number(e.target.value))?.systemName ?? '');
                }}>
                  <option value="">Select an active pilot</option>
                  {pilots.data?.pilots?.filter((p: { active: boolean }) => p.active).map((p: { id: number; systemName: string }) =>
                    <option key={p.id} value={p.id}>{p.systemName} (#{p.id})</option>)}
                </select>
                {pilots.error && <p role="alert" className="text-xs text-destructive">{pilots.error.message} <button className="underline" onClick={() => pilots.refetch()}>Retry pilot contexts</button></p>}
                {projectId && !pilots.isLoading && !pilots.error && !pilots.data?.pilots?.length && <p className="text-xs">Register a pilot in the Pilot Systems tab first.</p>}
              </div>
              <div className="space-y-2">
                <label htmlFor="asset" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Asset Reference (CM ID)</label>
                <Input id="asset" placeholder="cm-ci:<real inventory ID>" value={asset} onChange={e => setAsset(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="controlCandidate" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Control Candidate</label>
                <Input id="controlCandidate" value={controlCandidate} onChange={e => setControlCandidate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="sourceClass" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Source Class</label>
                <select id="sourceClass" className="w-full bg-background border rounded p-2 text-sm" value={sourceClass} onChange={e => setSourceClass(e.target.value)}>
                  {(sources?.priority ?? ['cmmc-collector']).map((value: string) => <option key={value} value={value}>{value}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="sourceRecord" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Retained source record ID</label>
                {sourceClass === 'cmmc-collector' ? <select id="sourceRecord" className="w-full bg-background border rounded p-2 text-sm" value={sourceRecord} disabled={!projectId} onChange={e => setSourceRecord(e.target.value)}>
                  <option value="">Select a retained collection artifact</option>
                  {artifacts.data?.artifacts?.filter((a: { sourceType: string }) => ['collector', 'otcomply', 'verigate'].includes(a.sourceType))
                    .map((a: { id: string; originalFilename?: string }) => <option key={a.id} value={a.id}>{a.originalFilename ?? a.id} — {a.id}</option>)}
                </select> : <Input id="sourceRecord" value={sourceRecord} onChange={e => setSourceRecord(e.target.value)} />}
                {sourceClass === 'cmmc-collector' && projectId && <div className="text-xs space-y-1">
                  {artifacts.isLoading ? <p>Loading retained artifact references…</p> : artifacts.error ? <p role="alert" className="text-destructive">{artifacts.error.message}</p> : null}
                  <button className="underline" onClick={() => artifacts.refetch()}>Refresh collection artifacts</button>
                  <p><a className="underline" href={`${import.meta.env.BASE_URL}cmmc-l2`}>Open Evidence Collection</a> to retain an approved collector run first. A listed artifact still requires qualification and independent review.</p>
                </div>}
              </div>

              <div className="space-y-2">
                <label htmlFor="requirementId" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Exact requirement ID (if multiple catalog versions)</label>
                <Input id="requirementId" type="number" min="1" value={requirementId} onChange={e => setRequirementId(e.target.value)} />
              </div>
              <div className="col-span-2 space-y-3 pt-2">
                <Button variant="outline" onClick={handleQualify} disabled={!complete || qualify.isPending || propose.isPending} className="w-full">
                  {qualify.isPending ? 'Checking retained source…' : 'Check collection readiness'}
                </Button>
                {qualify.error && <p role="alert" className="text-xs text-destructive">{qualify.error.message}</p>}
                {currentCheck && <div role="status" className="text-xs space-y-1 border rounded p-3">
                  <p className="font-semibold">{currentCheck.state === 'READY_TO_SUBMIT' ? 'Source reference checks passed — not accepted evidence' : 'Collection blocked'}</p>
                  {currentCheck.diagnostic && <p>{currentCheck.diagnostic}</p>}
                  {currentCheck.sourceSha256 && <p className="font-mono break-all">Source SHA-256: {currentCheck.sourceSha256}</p>}
                  <p>No independent acceptance, byte-level verification, native execution attestation, engineering-math qualification or decision authority is established by this check.</p>
                </div>}
                <Button onClick={handlePropose} disabled={propose.isPending || qualify.isPending || !currentCheck || currentCheck.state !== 'READY_TO_SUBMIT'} className="w-full font-bold">
                  {propose.isPending ? 'Submitting...' : 'Submit Proposal'}
                </Button>
              </div>
            </div>
          </div>

          <section aria-label="My saved evidence submissions" className="space-y-3">
            <h3 className="font-bold">My saved evidence submissions</h3>
            {!projectId ? <p className="text-sm">Select a project to load saved submissions.</p> : own.isLoading ? <p>Loading saved submissions…</p> :
              own.error ? <p role="alert" className="text-sm text-destructive">{own.error.message} <button className="underline" onClick={() => own.refetch()}>Retry saved submissions</button></p> :
              !own.data?.proposals?.length ? <p className="text-sm text-muted-foreground">No saved submissions for this project.</p> :
              <ul className="space-y-2">{own.data.proposals.map((p: any) => <li className="text-xs border rounded p-3 break-all" key={p.proposalId}>
                <strong>{p.state}</strong> — {p.controlCandidate} — {p.sourceClass} — {p.sourceRecord}<br />{p.proposalId}
              </li>)}</ul>}
            {own.data?.truncated && <p className="text-xs">Showing the latest 100 submissions.</p>}
          </section>

          <div className="space-y-6 pt-6 border-t border-border/50">
            <div>
              <h3 className="text-lg font-bold flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-primary" />
                Independent Review Queue
              </h3>
              <p className="text-sm text-muted-foreground">
                Proposals requiring independent review. Note: server enforces identity — you cannot review your own proposals.
              </p>
            </div>

            {!projectId ? <p className="text-sm">Select a project to load independent reviews.</p> : loadingProposals ? (
              <div className="p-8 text-center text-muted-foreground font-mono text-sm animate-pulse border border-border/50 rounded-xl bg-card">Loading proposals...</div>
            ) : proposalsError ? <p role="alert" className="text-sm text-destructive">
              {proposalsError.message === 'reviewer_role_required' ? 'An independent authorized administrator must review your submissions. Your own saved submissions are shown above.' : proposalsError.message}
              {' '}<button className="underline" onClick={() => retryProposals()}>Retry review queue</button>
            </p> : proposals.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground border border-dashed border-border/50 rounded-xl bg-card/50">
                <ShieldCheck className="w-8 h-8 mx-auto mb-3 opacity-20" />
                <p className="text-sm">No pending proposals available for your review in Project {projectId}.</p>
              </div>
            ) : (
              <div className="grid gap-4">
                {proposals.map((p: any) => (
                  <div key={p.proposalId} className="bg-card border border-border/50 p-5 rounded-xl shadow-sm flex flex-col gap-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-mono text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded uppercase tracking-widest inline-block mb-2">
                          {p.controlCandidate}
                        </div>
                        <h4 className="font-bold text-sm">Asset: {p.assetReference}</h4>
                        <div className="text-xs text-muted-foreground mt-1">System: {p.systemKey}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase font-mono text-muted-foreground">Proposed By</div>
                        <div className="text-xs font-medium">{p.proposedBy}</div>
                      </div>
                    </div>
                    
                    <div className="bg-muted/30 p-3 rounded-lg border border-border/50 space-y-1">
                      <div className="text-xs">
                        <span className="font-semibold text-muted-foreground w-20 inline-block">Source:</span> 
                        <span className="font-mono">{p.sourceClass}</span>
                      </div>
                      <div className="text-xs">
                        <span className="font-semibold text-muted-foreground w-20 inline-block">Record:</span> 
                        <span className="font-mono text-foreground break-all">{p.sourceRecord}</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground pt-2">
                        Proposal ID: {p.proposalId}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1 border-emerald-500/50 text-emerald-500 hover:bg-emerald-500/10" onClick={() => handleReview(p.proposalId, 'accepted')} disabled={review.isPending}>
                        Accept
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1 border-destructive/50 text-destructive hover:bg-destructive/10" onClick={() => handleReview(p.proposalId, 'rejected')} disabled={review.isPending}>
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}