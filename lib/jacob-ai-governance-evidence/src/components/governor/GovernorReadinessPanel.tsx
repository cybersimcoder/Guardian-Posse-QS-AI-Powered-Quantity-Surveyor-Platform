import { CheckCircle2, AlertTriangle, RefreshCw, Wand2 } from 'lucide-react';
import { constraintGuidance, type Readiness } from '@/lib/governorSetup';

interface Props {
  readiness: Readiness;
  loading: boolean;
  error: boolean;
  failedSources?: string[];
  onRetry: () => void;
  onOpenSetup: () => void;
}

/** Current readiness first, then the single next explicit action. Loading/failure is distinct from "missing". */
export function GovernorReadinessPanel({ readiness, loading, error, failedSources, onRetry, onOpenSetup }: Props) {
  if (loading) {
    return (
      <div className="mb-4 space-y-2" aria-busy="true" data-testid="governor-readiness-loading">
        <div className="h-3 w-1/2 rounded bg-muted/40 animate-pulse" /><div className="h-3 w-3/4 rounded bg-muted/40 animate-pulse" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="mb-4 p-3 border border-red-500/30 bg-red-500/5 rounded-lg text-xs space-y-1.5" data-testid="governor-readiness-error">
        <p className="text-red-400 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {failedSources?.length ? 'Could not load all required Governor records for this project, so readiness is unknown.' : 'Could not load the registry or policy for this project, so readiness is unknown.'}</p>
        {failedSources?.length ? <p role="alert">Unavailable: {failedSources.join('; ')}. Retry after restoring the API session or service. No readiness or authority was inferred.</p> : null}
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 underline" data-testid="button-retry-governor-sources"><RefreshCw className="w-3 h-3" /> Retry</button>
      </div>
    );
  }
  const { activePolicy, eligibleAgents, eligibleTools, ready } = readiness;
  if (ready) {
    return (
      <div className="mb-4 p-3 border border-emerald-500/30 bg-emerald-500/5 rounded-lg text-xs flex items-start justify-between gap-3" data-testid="governor-readiness-ready">
        <span className="flex items-start gap-2 text-emerald-500">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Ready to propose under policy v{activePolicy!.version}: {eligibleAgents.length} agent(s), {eligibleTools.length} tool(s). Next: choose an agent and tool, review the payload, and propose. The server revalidates every proposal and execution.
            {constraintGuidance(activePolicy).map(g => <span key={g} className="block mt-1 text-amber-500" data-testid="governor-constraint-guidance">{g}</span>)}
          </span>
        </span>
        <button type="button" onClick={onOpenSetup} className="underline text-muted-foreground shrink-0">Adjust setup</button>
      </div>
    );
  }
  const reason = !activePolicy
    ? 'No active policy found, so proposals cannot be submitted yet.'
    : eligibleAgents.length === 0
      ? `Active policy v${activePolicy.version} allows no active registered agent.`
      : `Active policy v${activePolicy.version} allows no active supported tool.`;
  return (
    <div className="mb-4 p-3 border border-amber-500/30 bg-amber-500/5 rounded-lg text-xs space-y-2" data-testid="governor-readiness-setup">
      <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" /> {reason}</p>
      <button type="button" onClick={onOpenSetup} data-testid="button-open-governor-setup"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground font-semibold">
        <Wand2 className="w-3.5 h-3.5" /> Set up agent, tools, and policy
      </button>
    </div>
  );
}
