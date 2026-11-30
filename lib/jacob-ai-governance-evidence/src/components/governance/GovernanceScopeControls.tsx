import { AlertCircle, ChevronRight, RefreshCw } from 'lucide-react';
import type { GovernanceContext } from '@workspace/api-client-react';
import { approvalEligibility } from '@/lib/governanceContext';

const selectCls = 'w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50';

interface ProjectProps {
  ctx: GovernanceContext | undefined;
  isLoading: boolean;
  isError: boolean;
  signedIn: boolean;
  onRetry: () => void;
  projectId: number | null;
  onSelect: (id: number | null) => void;
  restoredDenied: boolean;
  allowNone?: boolean;
}

export function GovernanceProjectSelect({ ctx, isLoading, isError, signedIn, onRetry, projectId, onSelect, restoredDenied, allowNone }: ProjectProps) {
  if (!signedIn) return <p data-testid="governance-project-signed-out" className="text-xs text-muted-foreground">Sign in to choose an authorized project.</p>;
  if (isLoading) return <div data-testid="governance-project-loading" className="h-9 rounded-md bg-muted/40 animate-pulse" />;
  if (isError || !ctx) return (
    <div role="alert" data-testid="governance-project-error" className="flex items-center gap-2 text-xs text-destructive">
      <AlertCircle className="w-3.5 h-3.5" /> Authorized projects could not be loaded.
      <button type="button" data-testid="button-retry-governance-context" onClick={onRetry} className="inline-flex items-center gap-1 underline"><RefreshCw className="w-3 h-3" /> Retry</button>
    </div>
  );
  if (ctx.projects.length === 0) return (
    <div data-testid="governance-no-projects" className="text-xs text-muted-foreground">
      You have no authorized projects.{' '}
      <a href="/projects" data-testid="link-governance-create-project" className="inline-flex items-center gap-0.5 text-primary hover:underline">Create one in Guardian QS <ChevronRight className="w-3 h-3" /></a>
    </div>
  );
  const current = ctx.projects.find(p => p.id === projectId);
  return (
    <div className="space-y-1">
      <select aria-label="Project" data-testid="select-governance-project" value={projectId ?? ''}
        onChange={e => onSelect(e.target.value ? Number(e.target.value) : null)} className={selectCls}>
        {(allowNone || projectId === null) && <option value="">No project</option>}
        {ctx.projects.map(p => <option key={p.id} value={p.id}>{p.name} · #{p.id}</option>)}
      </select>
      {current && <p data-testid="text-governance-project" className="text-[11px] font-mono text-muted-foreground">{current.name} <span className="text-primary">#{current.id}</span></p>}
      {restoredDenied && <p role="status" data-testid="governance-restored-denied" className="text-[11px] text-amber-500">Your previously selected project is no longer authorized for this account and was cleared.</p>}
    </div>
  );
}

interface ApproverProps {
  ctx: GovernanceContext | undefined;
  value: string;
  onChange: (email: string) => void;
  legacyName?: string | null;
}

export function ApproverSelect({ ctx, value, onChange, legacyName }: ApproverProps) {
  if (!ctx) return <div className="h-9 rounded-md bg-muted/40 animate-pulse" />;
  const elig = approvalEligibility(ctx, value);
  return (
    <div className="space-y-1">
      <select aria-label="Approver" data-testid="select-approver" value={value} onChange={e => onChange(e.target.value)} className={selectCls}>
        <option value="">Select qualified super admin</option>
        {ctx.approvers.map(a => (
          <option key={a.email} value={a.email}>{a.label} ({a.email}){a.email.toLowerCase() === ctx.actorEmail.toLowerCase() ? ' · you' : ''}</option>
        ))}
      </select>
      {ctx.approvers.length === 0 && <p className="text-[11px] text-muted-foreground">No qualified super admins were returned by the server.</p>}
      {legacyName && <p data-testid="text-legacy-approver" className="text-[11px] text-amber-500">Historical approver name "{legacyName}" was free text and is unverified; it is not treated as an approval.</p>}
      {value && !elig.allowed && <p data-testid="text-approver-ineligible" className="text-[11px] text-muted-foreground">{elig.reason}</p>}
    </div>
  );
}
