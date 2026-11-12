import { useEffect, useState } from 'react';
import { usePilots, useCreatePilot, useCollectionProjects } from './api';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Target, Plus } from 'lucide-react';
import { PilotDetailView } from './PilotDetailView';

export function PilotSystemsView() {
  const projectsQuery = useCollectionProjects();
  const projects: { id: number; name: string }[] = Array.isArray(projectsQuery.data) ? projectsQuery.data : projectsQuery.data?.projects ?? [];
  const { projectId, select: setProjectId, scope } = useEvidenceProjectScope(projectsQuery.isError ? undefined : projects);
  const [selectedPilot, setSelectedPilot] = useState<{ id: number; projectId: number | null; scope: string } | null>(null);
  useEffect(() => { setSelectedPilot(null); setNewName(''); setNewBoundary(''); }, [projectId, scope]);

  const { data, isLoading, error, refetch } = usePilots(projectId ?? 0);
  const createPilot = useCreatePilot();
  const { toast } = useToast();

  const [newName, setNewName] = useState('');
  const [newBoundary, setNewBoundary] = useState('');

  const handleCreate = () => {
    if (!projectId || !newName || !newBoundary) return;
    createPilot.mutate({ projectId, systemName: newName, systemBoundary: newBoundary }, {
      onSuccess: () => {
        toast({ title: 'Pilot created' });
        setNewName('');
        setNewBoundary('');
      },
      onError: (err: any) => toast({ title: 'Creation failed', description: err.message, variant: 'destructive' })
    });
  };

  const pilots = data?.pilots || [];

  if (projectId && selectedPilot?.projectId === projectId && selectedPilot.scope === scope) {
    return <PilotDetailView key={`${scope}:${projectId}:${selectedPilot.id}`} pilotId={selectedPilot.id} onBack={() => setSelectedPilot(null)} />;
  }

  return (
    <div className="flex h-[600px]">
      <div className="w-80 border-r border-border/50 bg-muted/10 flex flex-col">
        <div className="p-4 border-b border-border/50">
          <label htmlFor="pilot-project" className="text-[10px] font-semibold text-muted-foreground font-mono uppercase tracking-wider mb-2 block">Authorized project</label>
          <div className="flex gap-2">
            <select id="pilot-project" value={projectId ?? ''} onChange={e => setProjectId(e.target.value ? Number(e.target.value) : null)}
              disabled={projectsQuery.isLoading} className="w-full bg-background border rounded p-2 text-sm">
              <option value="">Select project</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name} (#{p.id})</option>)}
            </select>
          </div>
          {projectsQuery.isError && <p role="alert" className="text-xs text-destructive">Authorized projects unavailable. <button onClick={() => projectsQuery.refetch()} className="underline">Retry projects</button></p>}
          {!projectsQuery.isLoading && !projectsQuery.isError && projects.length === 0 && <p className="text-xs">No authorized projects. <a href="/projects" className="underline">Open QS projects</a></p>}
        </div>
        
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {!projectId ? <p className="p-4 text-xs text-muted-foreground">Select an authorized project to load its pilots.</p> : isLoading ? (
            <div className="p-4 text-xs font-mono text-muted-foreground animate-pulse">Loading pilots...</div>
          ) : error ? <div role="alert" className="p-4 text-xs text-destructive">{error.message} <button className="underline" onClick={() => refetch()}>Retry pilots</button></div> : pilots.length === 0 ? (
            <div className="p-4 text-xs text-muted-foreground text-center">No pilots found for project {projectId}.</div>
          ) : (
            pilots.map((p: any) => (
              <button
                key={p.id}
                onClick={() => setSelectedPilot({ id: p.id, projectId, scope })}
                className="w-full text-left p-3 rounded-lg hover:bg-muted/50 transition-colors border border-transparent hover:border-border/50"
              >
                <div className="font-semibold text-sm truncate flex items-center gap-2">
                  <Target className="w-4 h-4 text-primary" />
                  {p.systemName}
                </div>
                <div className="text-xs text-muted-foreground mt-1 truncate font-mono">ID: {p.id}</div>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="flex-1 p-8 bg-background flex flex-col justify-center items-center relative">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-primary/20">
              <Plus className="w-6 h-6 text-primary" />
            </div>
            <h3 className="text-xl font-bold tracking-tight">Register Pilot System</h3>
            <p className="text-sm text-muted-foreground mt-1">Define a new assessment boundary for project {projectId}</p>
          </div>

          <div className="space-y-4 bg-card border border-border/50 p-6 rounded-xl shadow-sm">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">System Name</label>
              <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g., Core Evidence Broker" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider font-mono text-muted-foreground">System Boundary</label>
              <Input value={newBoundary} onChange={e => setNewBoundary(e.target.value)} placeholder="e.g., API servers and database only" />
            </div>
            <Button onClick={handleCreate} disabled={!projectId || createPilot.isPending || !newName || !newBoundary} className="w-full font-bold">
              {createPilot.isPending ? 'Creating...' : 'Register Pilot'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
