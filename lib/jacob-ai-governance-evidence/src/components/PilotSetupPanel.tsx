import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Loader2, Plus, AlertCircle, ChevronRight } from 'lucide-react';
import type { AssessmentPilot } from '@workspace/api-client-react';
import { createPilot, cyberKeys, describeSourceError } from '@/lib/cyberSourcesApi';

interface Props {
  projects: { id: number; name: string }[];
  pilots: { id: number; projectId: number; systemName: string }[];
  projectId: number | null;
  onProjectChange: (id: number | null) => void;
  onCreated: (pilot: AssessmentPilot) => void | Promise<void>;
  onSelectExisting: (projectId: number, pilotId: number) => void;
  /** Re-reads authorized pilots, used after a failure to detect a pilot the server may have created. */
  onRecheck: () => void;
}

export function PilotSetupPanel({ projects, pilots, projectId, onProjectChange, onCreated, onSelectExisting, onRecheck }: Props) {
  const [systemName, setSystemName] = useState('');
  const [systemBoundary, setSystemBoundary] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const m = useMutation({ mutationFn: createPilot });

  if (projects.length === 0) {
    return (
      <div data-testid="pilot-setup-no-projects" className="bg-card border border-primary/30 rounded-lg p-6">
        <h2 className="font-semibold text-foreground">Create a project first</h2>
        <p className="mt-2 text-sm text-muted-foreground">Assessment pilots belong to a Guardian QS project. You have no authorized projects yet.</p>
        <a href="/projects" data-testid="link-create-project" className="inline-flex items-center gap-1 mt-3 text-sm font-mono text-primary hover:underline">
          Create a project in Guardian QS <ChevronRight className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  const name = systemName.trim();
  const boundary = systemBoundary.trim();
  const duplicate = projectId !== null ? pilots.find(p => p.projectId === projectId && p.systemName.trim().toLowerCase() === name.toLowerCase()) : undefined;
  const canSubmit = projectId !== null && name.length > 0 && boundary.length > 0 && !m.isPending && !duplicate;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || projectId === null) return;
    setError(null); setNotice(null);
    try {
      const result = await m.mutateAsync({ projectId, systemName: name, systemBoundary: boundary });
      setSystemName(''); setSystemBoundary('');
      void queryClient.invalidateQueries({ queryKey: cyberKeys.all });
      await onCreated(result.pilot);
    } catch (err) {
      const e = err as { status?: number; data?: { pilot?: AssessmentPilot } | null };
      if (e?.status === 409 && e.data?.pilot) {
        // A pilot with this name already exists with a different boundary; it was not overwritten.
        const p = e.data.pilot;
        setNotice(p.active
          ? `This project already has an existing system scope ("${p.systemName}"). It was not changed and is now selected.`
          : `This project already has an existing system scope ("${p.systemName}") that is inactive. It was not changed; no active posture is shown for it.`);
        void queryClient.invalidateQueries({ queryKey: cyberKeys.all });
        onSelectExisting(e.data.pilot.projectId, e.data.pilot.id);
        onRecheck();
        return;
      }
      setError(describeSourceError(err));
      onRecheck();
    }
  }

  return (
    <form onSubmit={submit} data-testid="form-create-pilot" className="bg-card border border-primary/30 rounded-lg p-6 space-y-4">
      <div>
        <h2 className="font-semibold text-foreground">Set up an assessment pilot</h2>
        <p className="mt-1 text-sm text-muted-foreground">A pilot names the system and boundary being assessed. Creating one records scope only; it is not an assessment or certification.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Project
          <select aria-label="Pilot project" data-testid="select-pilot-project" value={projectId ?? ''}
            onChange={e => onProjectChange(e.target.value ? Number(e.target.value) : null)}
            className="mt-1 w-full bg-background border border-border rounded px-2 py-2 text-xs normal-case tracking-normal text-foreground">
            <option value="">Select project</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground font-mono uppercase tracking-wider">System name
          <input aria-label="System name" data-testid="input-system-name" value={systemName} maxLength={200}
            onChange={e => setSystemName(e.target.value)} placeholder="e.g. Engineering CUI enclave"
            className="mt-1 w-full bg-background border border-border rounded px-2 py-2 text-xs normal-case tracking-normal text-foreground" />
        </label>
      </div>
      <label className="block text-xs text-muted-foreground font-mono uppercase tracking-wider">System boundary
        <textarea aria-label="System boundary" data-testid="input-system-boundary" value={systemBoundary} maxLength={4000} rows={3}
          onChange={e => setSystemBoundary(e.target.value)} placeholder="Assets, networks, users and data flows in scope"
          className="mt-1 w-full bg-background border border-border rounded px-2 py-2 text-xs normal-case tracking-normal text-foreground resize-y" />
      </label>
      {duplicate && (
        <div data-testid="pilot-duplicate" className="text-xs text-yellow-300 flex flex-wrap items-center gap-2">
          A pilot named "{duplicate.systemName}" already exists in this project.
          <button type="button" className="underline" onClick={() => onSelectExisting(duplicate.projectId, duplicate.id)}>Select it</button>
        </div>
      )}
      {notice && (
        <div role="status" data-testid="pilot-existing-scope" className="text-xs text-yellow-300 bg-yellow-900/20 border border-yellow-700/30 rounded px-3 py-2">{notice}</div>
      )}
      {error && (
        <div role="alert" data-testid="pilot-create-error" className="flex items-start gap-2 text-xs text-red-400 bg-red-900/20 border border-red-700/30 rounded px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {error} Your input was kept; existing pilots are being re-checked before you retry.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" data-testid="button-create-pilot" disabled={!canSubmit}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed">
          {m.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
          {m.isPending ? 'Creating...' : 'Create pilot'}
        </button>
        <Link href="/nuclear-compliance" data-testid="link-pilot-review" className="text-xs font-mono text-primary hover:underline">Review pilot systems</Link>
      </div>
    </form>
  );
}
