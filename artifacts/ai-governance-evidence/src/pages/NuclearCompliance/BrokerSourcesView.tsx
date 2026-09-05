import { useState } from 'react';
import { useBrokerSources, useProposeEvidence, useReviewProposal, usePendingProposals } from './api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { ShieldCheck, UserCheck } from 'lucide-react';

export function BrokerSourcesView() {
  const { data: sources, isLoading: loadingSources } = useBrokerSources();
  const propose = useProposeEvidence();
  const review = useReviewProposal();
  const { toast } = useToast();

  const [projectId, setProjectId] = useState('1');
  const { data: proposalsData, isLoading: loadingProposals } = usePendingProposals(projectId ? Number(projectId) : null);

  const [system, setSystem] = useState('broker-core');
  const [asset, setAsset] = useState('cm-ci:1');
  const [controlCandidate, setControlCandidate] = useState('AC-1');
  const [sourceClass, setSourceClass] = useState('cmmc-collector');
  const [sourceRecord, setSourceRecord] = useState('rec-1234');

  const handlePropose = () => {
    if (!system || !asset || !controlCandidate || !sourceRecord) {
      toast({ title: 'All fields required', variant: 'destructive' });
      return;
    }
    
    propose.mutate({ 
      projectId: Number(projectId), 
      system, 
      asset, 
      controlCandidate, 
      sourceClass, 
      sourceRecord 
    }, {
      onSuccess: () => {
        toast({ title: 'Proposal submitted' });
        setSourceRecord(''); // Clear record to allow another quick submission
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
        <h3 className="text-xs font-semibold font-mono uppercase tracking-wider text-muted-foreground">Supported Sources</h3>
        {loadingSources ? (
          <div className="animate-pulse text-xs text-muted-foreground">Loading...</div>
        ) : (
          <ul className="space-y-1">
            {sources?.priority?.map((src: string) => (
              <li key={src} className="text-sm font-mono p-2 bg-background border border-border/50 rounded flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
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
              <p className="text-sm text-muted-foreground">Propose evidence from connected sources to be independently reviewed.</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4 bg-card border border-border/50 p-6 rounded-xl shadow-sm">
              <div className="space-y-2">
                <label htmlFor="projectId" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Project ID</label>
                <Input id="projectId" type="number" value={projectId} onChange={e => setProjectId(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="system" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">System Name</label>
                <Input id="system" value={system} onChange={e => setSystem(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="asset" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Asset Reference (CM ID)</label>
                <Input id="asset" value={asset} onChange={e => setAsset(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="controlCandidate" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Control Candidate</label>
                <Input id="controlCandidate" value={controlCandidate} onChange={e => setControlCandidate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="sourceClass" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Source Class</label>
                <Input id="sourceClass" value={sourceClass} onChange={e => setSourceClass(e.target.value)} />
              </div>
              <div className="space-y-2">
                <label htmlFor="sourceRecord" className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">Source Record URI</label>
                <Input id="sourceRecord" value={sourceRecord} onChange={e => setSourceRecord(e.target.value)} />
              </div>

              <div className="col-span-2 pt-2">
                <Button onClick={handlePropose} disabled={propose.isPending} className="w-full font-bold">
                  {propose.isPending ? 'Submitting...' : 'Submit Proposal'}
                </Button>
              </div>
            </div>
          </div>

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

            {loadingProposals ? (
              <div className="p-8 text-center text-muted-foreground font-mono text-sm animate-pulse border border-border/50 rounded-xl bg-card">Loading proposals...</div>
            ) : proposals.length === 0 ? (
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