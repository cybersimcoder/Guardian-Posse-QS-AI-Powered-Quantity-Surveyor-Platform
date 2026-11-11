import { useState } from 'react';
import { usePilots, useCreatePilot } from './api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Target, Plus } from 'lucide-react';
import { PilotDetailView } from './PilotDetailView';

export function PilotSystemsView() {
  const [projectId, setProjectId] = useState<number>(1);
  const [projectIdInput, setProjectIdInput] = useState('1');
  const [selectedPilot, setSelectedPilot] = useState<number | null>(null);

  const { data, isLoading, error, refetch } = usePilots(projectId);
  const createPilot = useCreatePilot();
  const { toast } = useToast();

  const [newName, setNewName] = useState('');
  const [newBoundary, setNewBoundary] = useState('');

  const handleCreate = () => {
    if (!newName || !newBoundary) return;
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

  if (selectedPilot) {
    return <PilotDetailView pilotId={selectedPilot} onBack={() => setSelectedPilot(null)} />;
  }

  return (
    <div className="flex h-[600px]">
      <div className="w-80 border-r border-border/50 bg-muted/10 flex flex-col">
        <div className="p-4 border-b border-border/50">
          <label className="text-[10px] font-semibold text-muted-foreground font-mono uppercase tracking-wider mb-2 block">Context Project ID</label>
          <div className="flex gap-2">
            <Input 
              value={projectIdInput} 
              onChange={e => setProjectIdInput(e.target.value)} 
              className="h-8 font-mono text-sm"
              type="number"
            />
            <Button size="sm" variant="secondary" onClick={() => setProjectId(Number(projectIdInput))}>
              Load
            </Button>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {isLoading ? (
            <div className="p-4 text-xs font-mono text-muted-foreground animate-pulse">Loading pilots...</div>
          ) : error ? <div role="alert" className="p-4 text-xs text-destructive">{error.message} <button className="underline" onClick={() => refetch()}>Retry pilots</button></div> : pilots.length === 0 ? (
            <div className="p-4 text-xs text-muted-foreground text-center">No pilots found for project {projectId}.</div>
          ) : (
            pilots.map((p: any) => (
              <button
                key={p.id}
                onClick={() => setSelectedPilot(p.id)}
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
            <Button onClick={handleCreate} disabled={createPilot.isPending || !newName || !newBoundary} className="w-full font-bold">
              {createPilot.isPending ? 'Creating...' : 'Register Pilot'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
