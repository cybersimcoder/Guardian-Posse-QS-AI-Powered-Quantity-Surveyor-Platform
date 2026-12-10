import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { GuardianPolicy } from '@/hooks/use-guardian-governor';
import { apiHeaders, getApiBase } from '@/lib/api';
import { buildProjectPayload, payloadByteLength, type PayloadProject } from '@/lib/governorPayload';
import { toolSpec } from '@/lib/governorSetup';

interface Props {
  project: { id: number; name: string } | null;
  scope: string;
  agentId: string;
  toolId: string;
  policy: GuardianPolicy | null;
  value: string;
  locked: boolean;
  onChange: (value: string) => void;
}

export function GovernorPayloadEditor({ project, scope, agentId, toolId, policy, value, locked, onChange }: Props) {
  const [edited, setEdited] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const details = useQuery({
    queryKey: ['governor-payload-project', scope, project?.id],
    enabled: !!project && scope !== 'anonymous',
    queryFn: async ({ signal }): Promise<PayloadProject> => {
      const headers = apiHeaders();
      if (!headers.Authorization) throw new Error('Verified project session required.');
      const response = await fetch(`${getApiBase()}/api/projects/${project!.id}`, {
        headers, signal, credentials: 'omit', cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Project inputs unavailable (HTTP ${response.status}).`);
      const data = await response.json();
      if (data?.id !== project!.id || typeof data.name !== 'string') throw new Error('Project input scope mismatch.');
      // Explicit allowlist: never import owner identities, arbitrary metadata or file bytes.
      return {
        id: data.id, name: data.name,
        address: typeof data.address === 'string' ? data.address : null,
        clientName: typeof data.clientName === 'string' ? data.clientName : null,
        status: typeof data.status === 'string' ? data.status : undefined,
        photoCount: typeof data.photoCount === 'number' && Number.isFinite(data.photoCount) ? data.photoCount : undefined,
        overallCompletion: typeof data.overallCompletion === 'number' && Number.isFinite(data.overallCompletion) ? data.overallCompletion : null,
        lastUpdateDate: typeof data.lastUpdateDate === 'string' ? data.lastUpdateDate : null,
      };
    },
    staleTime: 30_000, refetchInterval: 30_000, retry: false,
  });
  const available = !details.isError && details.data?.id === project?.id && !!details.data;
  const draft = useMemo(() => buildProjectPayload(
    available ? details.data! : project, agentId, toolId, policy, available,
  ), [available, details.data, project, agentId, toolId, policy]);
  useEffect(() => {
    if (!locked && !edited && value !== draft) onChange(draft);
  }, [draft, value, locked, edited, onChange]);
  const bytes = payloadByteLength(value);
  const limit = policy?.document.maxPayloadBytes;
  const rebuild = () => { onChange(draft); setEdited(false); setConfirmReplace(false); };
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor="governor-payload" className="text-xs font-semibold">Payload Data</label>
      {locked ? <span className="text-xs text-amber-400">Locked for execution</span> :
        <button type="button" disabled={!project} className="text-xs text-primary underline disabled:opacity-50"
          onClick={() => edited ? setConfirmReplace(true) : rebuild()}>Rebuild from project inputs</button>}
    </div>
    <p className="text-xs text-muted-foreground">
      Starts with the selected project, available inputs, policy context and a detailed review checklist.
      Complete empty fields before proposing. Drafting does not grant authority or execute a task.
    </p>
    {details.isFetching && <p role="status" className="text-xs text-muted-foreground">Loading recorded project inputs…</p>}
    {details.isError && <p role="status" className="text-xs text-amber-400">Project details could not be loaded. The draft uses only the authorized project name and ID; other inputs remain unprovided.
      <button type="button" className="ml-2 underline" disabled={details.isFetching} onClick={() => void details.refetch()}>Retry project inputs</button>
    </p>}
    {edited && !locked && <p className="text-xs text-amber-400">Manual edits preserved. Rebuild explicitly to incorporate the current agent, tool, policy or project details.</p>}
    {confirmReplace && !locked && <div role="alert" className="rounded border border-amber-700 p-2 text-xs">
      Rebuilding replaces your manual payload edits with current project inputs.
      <button type="button" className="ml-2 underline" onClick={rebuild}>Replace my draft</button>
      <button type="button" className="ml-2 underline" onClick={() => setConfirmReplace(false)}>Keep editing</button>
    </div>}
    <textarea id="governor-payload" value={value} disabled={locked}
      onChange={event => { setEdited(true); setConfirmReplace(false); onChange(event.target.value); }}
      className="w-full h-80 min-h-48 px-3 py-2 rounded-lg bg-background border border-border outline-none font-mono text-xs resize-y disabled:opacity-50"
      placeholder="Select an authorized project to prepare its input payload…" />
    <p className="text-[11px] text-muted-foreground">{bytes.toLocaleString()} UTF-8 bytes{limit !== undefined ? ` / ${limit.toLocaleString()} policy limit` : ' · policy limit not available'}.</p>
    {limit !== undefined && bytes > limit && <p role="alert" className="text-xs text-red-400">Payload exceeds the active policy limit. Reduce the draft or obtain an appropriately reviewed policy; nothing is truncated.</p>}
    {toolSpec(toolId) && <p className="text-[11px] text-muted-foreground" data-testid="payload-template-note">
      {toolId === 'hash.sha256' ? 'Project draft is encoded as a JSON string for the hashing adapter.' :
        toolId === 'nucleus.nc2.roundtrip' ? 'This tool only accepts the fixed published probe; project data is not included.' : toolSpec(toolId)!.templateNote}
      {' '}Review before proposing; the exact payload hash is what gets approved.
    </p>}
  </div>;
}
