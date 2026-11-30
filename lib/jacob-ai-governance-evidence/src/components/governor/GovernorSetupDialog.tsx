import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, AlertTriangle, RefreshCw, ShieldCheck, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  useCreateGuardianAgent, useCreateGuardianTool, useCreateGuardianPolicy, useActivateGuardianPolicy,
  type GuardianAgent, type GuardianTool, type GuardianPolicy, type GuardianProposal,
} from '@/hooks/use-guardian-governor';
import {
  SUPPORTED_TOOLS, toolSpec, classifyAgentId, planTools, buildSetupPolicyDocument, policyCovers, pendingInvalidatedBy, policyBoundChanges, suggestedAgentId,
  type SupportedToolId,
} from '@/lib/governorSetup';

type Step = 'agent' | 'tools' | 'policy' | 'activate';
const STEPS: { id: Step; label: string }[] = [
  { id: 'agent', label: 'Agent' }, { id: 'tools', label: 'Tools' }, { id: 'policy', label: 'Policy' }, { id: 'activate', label: 'Activate' },
];

export interface GovernorSetupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  projectLabel: string;
  agents: GuardianAgent[] | undefined;
  tools: GuardianTool[] | undefined;
  policies: GuardianPolicy[] | undefined;
  proposals: GuardianProposal[] | undefined;
  sourcesLoading: boolean;
  /** True while any source list is refetching; used to gate retry after an ambiguous policy create. */
  sourcesFetching?: boolean;
  sourcesError: boolean;
  onRetrySources: () => void;
  onReady: (agentId: string, toolId: SupportedToolId) => void;
}

/** Stable comparison of policy documents (key-order independent), used to recognize an acknowledged-but-unseen create. */
function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().map(k => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

interface Ack { agentId: string | null; tools: SupportedToolId[]; policyVersion: number | null; policyFor: string | null }

/**
 * Guided, consent-based setup. Nothing is written on open; every write is an explicit click.
 * Mount with key={`${projectId}:${actor}`} so project/account changes discard the in-flight run.
 */
export function GovernorSetupDialog(props: GovernorSetupDialogProps) {
  const { open, onOpenChange, projectId, projectLabel, agents, tools, policies, proposals } = props;
  const createAgent = useCreateGuardianAgent();
  const createTool = useCreateGuardianTool();
  const createPolicy = useCreateGuardianPolicy();
  const activatePolicy = useActivateGuardianPolicy();

  const generation = useRef(0);
  const busyRef = useRef(false);
  useEffect(() => () => { generation.current += 1; busyRef.current = false; }, []);

  const [step, setStep] = useState<Step>('agent');
  const activeAgents = (agents ?? []).filter(a => a.status === 'active');
  const [agentInput, setAgentInput] = useState('');
  const suggested = suggestedAgentId(projectId);
  // Prefill only (no write): an existing active agent, else a stable project-based logical ID the user can edit.
  useEffect(() => { if (!agentInput && agents) setAgentInput(activeAgents[0]?.agentId ?? suggested); }, [activeAgents[0]?.agentId, !!agents]); // eslint-disable-line react-hooks/exhaustive-deps
  const [agentConsent, setAgentConsent] = useState(false);
  const [toolSel, setToolSel] = useState<SupportedToolId[]>(['echo.record']);
  const [policyChoice, setPolicyChoice] = useState<'new' | number>('new');
  const [activateConsent, setActivateConsent] = useState(false);
  const [ack, setAck] = useState<Ack>({ agentId: null, tools: [], policyVersion: null, policyFor: null });
  const [busy, setBusy] = useState(false);
  const [needsReconcile, setNeedsReconcile] = useState(false);
  const [status, setStatus] = useState<{ kind: 'idle' | 'working' | 'error' | 'success'; text: string }>({ kind: 'idle', text: '' });

  const agentCheck = classifyAgentId(agentInput, agents);
  const agentId = agentCheck.ok ? agentCheck.choice.agentId : '';
  const toolPlan = useMemo(() => planTools(toolSel, tools), [toolSel, tools]);
  const toolsBlocked = toolPlan.filter(t => t.status === 'blocked');
  const draftDoc = useMemo(() => agentId ? buildSetupPolicyDocument(agentId, toolSel) : null, [agentId, toolSel]);
  const coveringPolicies = useMemo(() => (policies ?? []).filter(p => agentId && toolSel.length && policyCovers(p, agentId, toolSel)).sort((a, b) => b.version - a.version), [policies, agentId, toolSel]);
  const activePolicy = (policies ?? []).find(p => p.enabled) ?? null;

  const selectionKey = `${agentId}|${[...toolSel].sort().join(',')}|${policyChoice}`;
  // An acknowledged policy only counts for the exact selection it was prepared for.
  useEffect(() => {
    setActivateConsent(false);
    setAck(a => a.policyFor !== null && a.policyFor !== selectionKey ? { ...a, policyVersion: null, policyFor: null } : a);
  }, [selectionKey]);
  const ackVersion = ack.policyFor === selectionKey ? ack.policyVersion : null;
  const targetVersion = policyChoice === 'new' ? ackVersion : (ack.policyFor === selectionKey ? policyChoice : null);
  const target = targetVersion != null ? (policies ?? []).find(p => p.version === targetVersion) ?? null : null;
  const invalidated = target ? pendingInvalidatedBy(target, proposals) : [];
  const changes = target && !target.enabled ? policyBoundChanges(activePolicy, target) : [];
  const weakens = changes.some(c => c.weakens);

  const sourcesReady = !props.sourcesLoading && !props.sourcesError && !!agents && !!tools && !!policies && !!proposals;
  const targetStillValid = !!target && !!agentId && policyCovers(target, agentId, toolSel)
    && (agents ?? []).some(a => a.agentId === agentId && a.status === 'active')
    && planTools(toolSel, tools).every(t => t.status === 'reuse');

  /** Runs one staged write; drops the result if project/account changed or the dialog unmounted meanwhile. */
  async function guarded<T>(label: string, fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
    const gen = generation.current;
    setStatus({ kind: 'working', text: label });
    try {
      const value = await fn();
      if (gen !== generation.current) return { ok: false };
      return { ok: true, value };
    } catch (e: any) {
      if (gen !== generation.current) return { ok: false };
      setStatus({ kind: 'error', text: `${label} failed: ${e?.message ?? 'Unknown error'}. Completed steps are kept; Retry resumes from here.` });
      return { ok: false };
    }
  }

  /** Registers missing agent/tools and snapshots the policy. Idempotent across retries. */
  const prepare = async () => {
    if (busyRef.current || !sourcesReady || (needsReconcile && !!props.sourcesFetching) || !agentCheck.ok || !agentConsent || toolsBlocked.length || !toolSel.length) return;
    busyRef.current = true; setBusy(true);
    const gen = generation.current;
    try {
      let next: Ack = { ...ack };
      const agentPresent = (agents ?? []).some(a => a.agentId === agentId && a.status === 'active');
      if (next.agentId !== agentId && !agentPresent && agentCheck.choice.kind === 'register') {
        const r = await guarded(`Registering logical agent ${agentId}`, () =>
          createAgent.mutateAsync({ projectId, agentId, metadata: { registrationContext: 'governor-setup', logicalIdentityOnly: true } }));
        if (!r.ok) return;
      }
      next = { ...next, agentId };
      setAck(next);
      for (const plan of toolPlan) {
        if (plan.status !== 'register' || next.tools.includes(plan.toolId)) continue;
        const spec = toolSpec(plan.toolId)!;
        const r = await guarded(`Registering tool ${plan.toolId}`, () =>
          createTool.mutateAsync({ projectId, toolId: plan.toolId, actionScopes: [spec.action] }));
        if (!r.ok) return;
        next = { ...next, tools: [...next.tools, plan.toolId] };
        setAck(next);
      }
      if (policyChoice === 'new' && next.policyVersion == null && draftDoc) {
        const want = canonicalJson(draftDoc);
        const existing = (policies ?? []).find(p => canonicalJson(p.document) === want);
        if (existing) {
          setNeedsReconcile(false);
          next = { ...next, policyVersion: existing.version, policyFor: selectionKey };
        } else {
          const r = await guarded('Creating immutable policy snapshot', () => createPolicy.mutateAsync({ projectId, document: draftDoc }));
          if (!r.ok) {
            // Ambiguous outcome: the version may exist. Reconcile against a fresh list before any new create.
            if (gen === generation.current) { setNeedsReconcile(true); props.onRetrySources(); }
            return;
          }
          setNeedsReconcile(false);
          const version = (r.value as any)?.policy?.version;
          if (typeof version !== 'number') {
            setStatus({ kind: 'error', text: 'The server did not confirm the new policy version. Refresh sources, then Retry; an identical existing snapshot will be reused instead of duplicated.' });
            return;
          }
          next = { ...next, policyVersion: version, policyFor: selectionKey };
        }
        setAck(next);
      }
      if (policyChoice !== 'new') { next = { ...next, policyVersion: policyChoice, policyFor: selectionKey }; setAck(next); }
      if (gen !== generation.current) return;
      setStatus({ kind: 'success', text: 'Registry and policy are prepared. Review the activation effect before activating.' });
      setStep('activate');
    } finally {
      if (gen === generation.current) { busyRef.current = false; setBusy(false); }
    }
  };

  const activate = async () => {
    if (busyRef.current || !sourcesReady || !target || !activateConsent) return;
    if (!targetStillValid) {
      setStatus({ kind: 'error', text: `Policy v${target.version} no longer matches the selected agent and tools, or a registry row is not active. Go back and prepare again.` });
      return;
    }
    if (target.enabled) { props.onReady(agentId, toolSel[0]); onOpenChange(false); return; }
    busyRef.current = true; setBusy(true);
    const gen = generation.current;
    try {
      const r = await guarded(`Activating policy v${target.version}`, () => activatePolicy.mutateAsync({ projectId, version: target.version }));
      if (!r.ok) return;
      setStatus({ kind: 'success', text: `Policy v${target.version} is active. The console is ready.` });
      props.onReady(agentId, toolSel[0]);
      onOpenChange(false);
    } finally {
      if (gen === generation.current) { busyRef.current = false; setBusy(false); }
    }
  };

  const stepIndex = STEPS.findIndex(s => s.id === step);
  const canNext = step === 'agent' ? agentCheck.ok && agentConsent : step === 'tools' ? toolSel.length > 0 && toolsBlocked.length === 0 : false;

  return (
    <Dialog open={open} onOpenChange={o => { if (!busy) onOpenChange(o); }}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto" data-testid="governor-setup-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" /> Set up the AI Governor</DialogTitle>
          <DialogDescription>
            Project <strong className="text-foreground" data-testid="setup-project">{projectLabel}</strong>. Nothing is written until you confirm each step.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex gap-1 text-[10px] font-mono uppercase tracking-widest" aria-label="Setup steps">
          {STEPS.map((s, i) => (
            <li key={s.id} className={`flex-1 border-t-2 pt-1 ${i <= stepIndex ? 'border-primary text-primary' : 'border-border text-muted-foreground'}`}>
              {i + 1}. {s.label}
            </li>
          ))}
        </ol>

        {!sourcesReady ? (
          props.sourcesError ? (
            <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/5 text-xs space-y-2" data-testid="setup-sources-error">
              <p className="text-red-400">Could not load the registry and policy lists for this project. Setup needs them to avoid duplicates.</p>
              <button type="button" onClick={props.onRetrySources} className="inline-flex items-center gap-1 underline"><RefreshCw className="w-3 h-3" /> Retry loading</button>
            </div>
          ) : (
            <div className="space-y-2" data-testid="setup-sources-loading" aria-busy="true">
              <div className="h-4 rounded bg-muted/40 animate-pulse" /><div className="h-4 w-2/3 rounded bg-muted/40 animate-pulse" />
            </div>
          )
        ) : (
          <div className="space-y-4 text-sm">
            {step === 'agent' && (
              <section className="space-y-3">
                <p className="text-xs text-muted-foreground">Choose the logical agent ID proposals will be attributed to. This is a governance identity only; it does not enroll, install, or connect an external AI system.</p>
                {activeAgents.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeAgents.map(a => (
                      <button key={a.agentId} type="button" onClick={() => setAgentInput(a.agentId)}
                        className={`px-2 py-1 rounded border text-xs font-mono ${agentInput === a.agentId ? 'border-primary text-primary' : 'border-border'}`}>
                        {a.agentId} (registered)
                      </button>
                    ))}
                  </div>
                )}
                <label className="block text-xs font-semibold">Logical agent ID
                  <input aria-label="Logical agent ID" value={agentInput} onChange={e => { setAgentInput(e.target.value); setAgentConsent(false); }}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-border font-mono text-sm" placeholder="e.g. analyst-assistant-01" />
                </label>
                {activeAgents.length === 0 && agentInput === suggested && <p className="text-[11px] text-muted-foreground" data-testid="setup-agent-suggested">Suggested stable ID for this project. Edit it if you prefer; nothing is registered until you confirm and run setup. Existing or revoked IDs are detected below.</p>}
                {!agentCheck.ok && agentInput && <p className="text-xs text-red-400" data-testid="setup-agent-error">{agentCheck.error}</p>}
                {agentCheck.ok && <p className="text-xs text-muted-foreground" data-testid="setup-agent-plan">{agentCheck.choice.kind === 'reuse' ? 'Already registered and active; it will be reused.' : 'Will be registered as a new logical agent.'}</p>}
                <label className="flex items-start gap-2 text-xs">
                  <input type="checkbox" checked={agentConsent} onChange={e => setAgentConsent(e.target.checked)} disabled={!agentCheck.ok} aria-label="Confirm logical agent" />
                  <span>I confirm this agent ID is a logical identity for governance records in this project.</span>
                </label>
              </section>
            )}

            {step === 'tools' && (
              <section className="space-y-2">
                <p className="text-xs text-muted-foreground">Only bounded, deterministic server adapters are available. Each selected tool will require human approval per proposal.</p>
                {SUPPORTED_TOOLS.map(t => {
                  const plan = planTools([t.toolId], tools)[0];
                  const checked = toolSel.includes(t.toolId);
                  return (
                    <label key={t.toolId} className={`flex items-start gap-2 p-2 rounded-lg border ${checked ? 'border-primary/50 bg-primary/5' : 'border-border'}`}>
                      <input type="checkbox" checked={checked} aria-label={`Tool ${t.toolId}`}
                        onChange={e => setToolSel(s => e.target.checked ? [...s, t.toolId] : s.filter(x => x !== t.toolId))} />
                      <span className="text-xs space-y-0.5">
                        <span className="block font-mono font-semibold">{t.toolId} <span className="text-muted-foreground">/ {t.action}</span></span>
                        <span className="block text-muted-foreground">{t.summary}</span>
                        <span className={`block ${plan.status === 'blocked' ? 'text-red-400' : 'text-muted-foreground'}`}>
                          {plan.status === 'reuse' ? 'Registered; will be reused.' : plan.status === 'register' ? 'Will be registered.' : plan.reason}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </section>
            )}

            {step === 'policy' && (
              <section className="space-y-3">
                <div className="p-3 rounded-lg border border-border bg-muted/10 text-xs font-mono space-y-1" data-testid="setup-review">
                  <div>project: {projectLabel}</div>
                  <div>agent: {agentId} ({agentCheck.ok && agentCheck.choice.kind === 'reuse' ? 'reuse' : 'register'})</div>
                  {toolPlan.map(t => <div key={t.toolId}>tool: {t.toolId}/{toolSpec(t.toolId)!.action} ({t.status}) approval required</div>)}
                </div>
                <fieldset className="space-y-1.5 text-xs">
                  <legend className="font-semibold mb-1">Policy</legend>
                  <label className="flex items-start gap-2">
                    <input type="radio" name="policy-choice" checked={policyChoice === 'new'} onChange={() => setPolicyChoice('new')} aria-label="Create new policy" />
                    <span>Create a new immutable policy allowing only this agent and these tools, approval required for every action, 1 MiB payload limit.{ackVersion != null && <> Created as v{ackVersion}.</>}</span>
                  </label>
                  {coveringPolicies.map(p => (
                    <label key={p.version} className="flex items-start gap-2">
                      <input type="radio" name="policy-choice" checked={policyChoice === p.version} onChange={() => setPolicyChoice(p.version)} aria-label={`Use policy v${p.version}`} />
                      <span>Use existing v{p.version}{p.enabled ? ' (already active)' : ' (inactive)'} - allows {p.document.allowedAgentIds.length} agent(s), {Object.keys(p.document.allowedToolActions).length} tool(s); approval: {Object.entries(p.document.approvalRequired).map(([a, r]) => `${a} ${r ? 'required' : 'not required'}`).join(', ')}.</span>
                    </label>
                  ))}
                </fieldset>
              </section>
            )}

            {step === 'activate' && (
              <section className="space-y-3" data-testid="setup-activate">
                {!target ? <p className="text-xs text-muted-foreground">No policy prepared yet. Go back to the Policy step.</p> : target.enabled ? (
                  <p className="text-xs text-emerald-500">Policy v{target.version} is already active. No activation needed.</p>
                ) : (
                  <>
                    <p className="text-xs">Activating <strong>v{target.version}</strong> replaces {activePolicy ? <>the active <strong>v{activePolicy.version}</strong></> : 'no current policy'}.</p>
                    <ul className="text-xs list-disc pl-4 space-y-0.5" data-testid="setup-activation-effect">
                      <li>{invalidated.length} pending proposal(s) under another policy will be invalidated.</li>
                      {changes.map(c => <li key={c.text} className={c.weakens ? 'text-amber-500 font-semibold' : ''}>{c.weakens ? 'Removes a limit: ' : ''}{c.text}</li>)}
                      {activePolicy && changes.length === 0 && <li>No bound differences from the active policy.</li>}
                    </ul>
                    {weakens && <p className="text-xs text-amber-500" data-testid="setup-weakens">This activation loosens limits enforced today. Confirm only if that is intended.</p>}
                    {!targetStillValid && <p className="text-xs text-red-400" data-testid="setup-target-stale">This policy does not cover the current selection or a registry row is inactive. Go back and prepare again.</p>}
                    <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">Target policy v{target.version} document</summary>
                      <pre className="mt-1 p-2 rounded bg-muted/20 overflow-x-auto text-[10px]" data-testid="setup-target-json">{JSON.stringify(target.document, null, 2)}</pre></details>
                    <label className="flex items-start gap-2 text-xs">
                      <input type="checkbox" checked={activateConsent} onChange={e => setActivateConsent(e.target.checked)} aria-label="Confirm activation" />
                      <span>I reviewed every bound change{weakens ? ', including removed limits,' : ''} and want to activate v{target.version}.</span>
                    </label>
                  </>
                )}
              </section>
            )}

            {needsReconcile && <p className="text-xs text-amber-500" data-testid="setup-reconcile">{props.sourcesFetching ? 'Checking whether the policy was created before retrying...' : 'Policy list refreshed. Retry reuses an identical snapshot if one was created.'}</p>}
            {status.kind !== 'idle' && (
              <p role="status" data-testid="setup-status" className={`text-xs flex items-start gap-1.5 ${status.kind === 'error' ? 'text-red-400' : status.kind === 'success' ? 'text-emerald-500' : 'text-muted-foreground'}`}>
                {status.kind === 'working' ? <Loader2 className="w-3 h-3 mt-0.5 animate-spin" /> : status.kind === 'error' ? <AlertTriangle className="w-3 h-3 mt-0.5" /> : <Check className="w-3 h-3 mt-0.5" />}
                {status.text}
              </p>
            )}

            <div className="flex justify-between gap-2 pt-2 border-t border-border">
              <button type="button" disabled={busy || stepIndex === 0} onClick={() => setStep(STEPS[stepIndex - 1].id)} className="px-3 py-1.5 rounded-md border border-border text-xs disabled:opacity-40">Back</button>
              {step === 'agent' || step === 'tools' ? (
                <button type="button" disabled={!canNext} onClick={() => setStep(STEPS[stepIndex + 1].id)} className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40">Next</button>
              ) : step === 'policy' ? (
                <button type="button" disabled={busy || !sourcesReady || (needsReconcile && !!props.sourcesFetching)} onClick={() => void prepare()} data-testid="button-setup-prepare" className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40">
                  {busy ? 'Working...' : status.kind === 'error' ? 'Retry' : policyChoice === 'new' && ackVersion == null ? 'Register and create policy' : 'Confirm registry'}
                </button>
              ) : (
                <button type="button" disabled={busy || !sourcesReady || !target || !targetStillValid || (!target.enabled && !activateConsent)} onClick={() => void activate()} data-testid="button-setup-activate" className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40">
                  {busy ? 'Activating...' : target?.enabled ? 'Use this policy' : target ? `Activate v${target.version}` : 'Activate'}
                </button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
