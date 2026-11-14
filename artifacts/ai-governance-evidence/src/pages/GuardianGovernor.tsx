import { useState, useMemo, useEffect, useRef } from 'react';
import { useUser } from '@clerk/react';
import {
  ShieldCheck, Database, Key, CheckCircle2, AlertTriangle, Lock, Plus, Link as LinkIcon, RefreshCw, Eye, X, Activity, Play, Check, ShieldAlert, Download, FileJson, FileText, CheckSquare, Clock
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useGovernanceContext, useGovernanceProjectScope, approvalEligibility, defaultApprover } from '@/lib/governanceContext';
import { GovernanceProjectSelect, ApproverSelect } from '@/components/governance/GovernanceScopeControls';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GovernorSetupDialog } from '@/components/governor/GovernorSetupDialog';
import { GovernorReadinessPanel } from '@/components/governor/GovernorReadinessPanel';
import { assessReadiness, toolSpec } from '@/lib/governorSetup';
import { SourceChainPanel } from '@/components/governance/SourceChainPanel';
import { TaskScopePolicyFields, TaskResourcePolicySummary } from '@/components/governor/TaskScopePolicyFields';

import {
  useGuardianAgents,
  useCreateGuardianAgent,
  useRevokeGuardianAgent,
  useGuardianTools,
  useCreateGuardianTool,
  useRevokeGuardianTool,
  useGuardianPolicies,
  useCreateGuardianPolicy,
  useActivateGuardianPolicy,
  useGuardianProposals,
  useProposeAction,
  useApproveAction,
  useExecuteAction,
  useExportGuardianEvidence,
  GuardianProposal
} from '@/hooks/use-guardian-governor';

export default function GuardianGovernor() {
  const { user } = useUser();
  const authUserId = user?.id ?? null;
  const govCtx = useGovernanceContext();
  const projectScope = useGovernanceProjectScope('governor', govCtx.data, govCtx.scope);
  const projectId = projectScope.projectId;
  const [approverEmail, setApproverEmail] = useState('');
  useEffect(() => { setApproverEmail(defaultApprover(govCtx.data)); }, [govCtx.data?.actorEmail, govCtx.data?.canApprove, govCtx.scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const approval = approvalEligibility(govCtx.data, approverEmail);
  const projectSelect = (
    <GovernanceProjectSelect ctx={govCtx.data} isLoading={govCtx.isLoading} isError={govCtx.isError}
      signedIn={govCtx.scope !== 'anonymous'} onRetry={() => void govCtx.refetch()}
      projectId={projectId} onSelect={projectScope.select} restoredDenied={projectScope.restoredDenied} />
  );

  const agentsQ = useGuardianAgents(projectId!);
  const toolsQ = useGuardianTools(projectId!);
  const policiesQ = useGuardianPolicies(projectId!);
  const proposalsQ = useGuardianProposals(projectId!);
  const { data: agentsData, isLoading: agentsLoading } = agentsQ;
  const { data: toolsData, isLoading: toolsLoading } = toolsQ;
  const { data: policiesData, isLoading: policiesLoading } = policiesQ;
  const { data: proposalsData, isLoading: proposalsLoading } = proposalsQ;
  const sourcesLoading = !!(agentsQ.isLoading || toolsQ.isLoading || policiesQ.isLoading || proposalsQ.isLoading);
  const sourcesError = !!(agentsQ.isError || toolsQ.isError || policiesQ.isError || proposalsQ.isError);
  const failedSources = [
    ['agents', agentsQ], ['tools', toolsQ], ['policies', policiesQ], ['proposals', proposalsQ],
  ].flatMap(([name, query]) => {
    const result = query as typeof agentsQ;
    return result.isError ? [`${name}: ${result.error?.message ?? 'unavailable'}`] : [];
  });
  const sourcesFetching = !!(agentsQ.isFetching || toolsQ.isFetching || policiesQ.isFetching || proposalsQ.isFetching);
  const retrySources = () => { void agentsQ.refetch?.(); void toolsQ.refetch?.(); void policiesQ.refetch?.(); void proposalsQ.refetch?.(); };
  const readiness = assessReadiness(agentsData?.agents, toolsData?.tools, policiesData?.policies);
  const [setupOpen, setSetupOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const reportError = (e: any) => { setActionNotice(null); setActionError(e?.message ?? 'Request failed.'); };

  const createAgent = useCreateGuardianAgent();
  const revokeAgent = useRevokeGuardianAgent();
  const createTool = useCreateGuardianTool();
  const revokeTool = useRevokeGuardianTool();
  const createPolicy = useCreateGuardianPolicy();
  const activatePolicy = useActivateGuardianPolicy();

  const proposeAction = useProposeAction();
  const approveAction = useApproveAction();
  const executeAction = useExecuteAction();
  const exportEvidence = useExportGuardianEvidence();

  const [newAgentId, setNewAgentId] = useState('');
  const [taskScopeEnabled, setTaskScopeEnabled] = useState(false);
  const [mathEnabled, setMathEnabled] = useState(false);
  const [mathRulesJson, setMathRulesJson] = useState('[]');
  const mathRules = useMemo(() => {
    try { const value = JSON.parse(mathRulesJson); return Array.isArray(value) ? value : null; }
    catch { return null; }
  }, [mathRulesJson]);
  const [scopeAgentId, setScopeAgentId] = useState('');
  const [scopeTaskId, setScopeTaskId] = useState('');
  const [scopeResources, setScopeResources] = useState('');
  const resourceIds = [...new Set(scopeResources.split(',').map(value => value.trim()).filter(Boolean))];
  const scopeIdentifier = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;
  const taskScopeReady = !!agentsData?.agents.some(agent => agent.status === 'active' && agent.agentId === scopeAgentId)
    && !!toolsData?.tools.some(tool => tool.status === 'active' && tool.toolId === 'echo.record' && (tool.actionScopes.includes('record') || tool.actionScopes.includes('echo.record:record')))
    && scopeIdentifier.test(scopeAgentId) && scopeIdentifier.test(scopeTaskId)
    && resourceIds.length > 0 && resourceIds.length <= 100 && resourceIds.every(value => scopeIdentifier.test(value));
  const handleCreateAgent = async () => {
    if (!newAgentId || !projectId) return;
    try {
      await createAgent.mutateAsync({ projectId, agentId: newAgentId, metadata: { registrationContext: "governor-console" } });
      setNewAgentId('');
    } catch (e: any) { reportError(e); }
  };
  const handleRevokeAgent = async (agentId: string) => {
    if (!projectId) return;
    if (confirm(`Revoke agent ${agentId}?`)) {
      try { await revokeAgent.mutateAsync({ projectId, agentId }); } catch (e: any) { reportError(e); }
    }
  };

  const [newToolId, setNewToolId] = useState<'echo.record' | 'hash.sha256' | 'nucleus.nc2.roundtrip' | ''>('');
  const handleCreateTool = async () => {
    if (!newToolId || !projectId) return;
    const actionScopes = newToolId === 'echo.record' ? ['record'] : newToolId === 'nucleus.nc2.roundtrip' ? ['verify'] : ['hash'];
    try {
      await createTool.mutateAsync({ projectId, toolId: newToolId, actionScopes });
      setNewToolId('');
    } catch (e: any) { reportError(e); }
  };
  const handleRevokeTool = async (toolId: string) => {
    if (!projectId) return;
    if (confirm(`Revoke tool ${toolId}?`)) {
      try { await revokeTool.mutateAsync({ projectId, toolId }); } catch (e: any) { reportError(e); }
    }
  };

  const handleCreatePolicy = async () => {
    if (!projectId) return;
    if (taskScopeEnabled && !taskScopeReady) return;
    if (mathEnabled && !mathRules) return;
    const agents = agentsData?.agents.filter(a => a.status === 'active').map(a => a.agentId) || [];
    const tools = toolsData?.tools.filter(t => t.status === 'active').map(t => t.toolId) || [];
    
    const allowedToolActions: Record<string, string[]> = {};
    const riskByAction: Record<string, 'low' | 'medium' | 'high' | 'critical'> = {};
    const approvalRequired: Record<string, boolean> = {};

    tools.forEach(t => {
      if (t === 'echo.record') {
        allowedToolActions[t] = ['record'];
        riskByAction['record'] = 'medium';
        approvalRequired['record'] = true;
      }
      if (t === 'hash.sha256' && !taskScopeEnabled && !mathEnabled) {
        allowedToolActions[t] = ['hash'];
        riskByAction['hash'] = 'low';
        approvalRequired['hash'] = false;
      }
      if (t === 'nucleus.nc2.roundtrip' && !taskScopeEnabled && !mathEnabled) {
        allowedToolActions[t] = ['verify'];
        riskByAction['verify'] = 'low';
        approvalRequired['verify'] = true;
      }
    });

    const doc = {
      allowedAgentIds: taskScopeEnabled ? [scopeAgentId] : agents,
      allowedToolActions,
      riskByAction,
      approvalRequired,
      maxPayloadBytes: 1048576,
      ...(mathEnabled ? { engineeringMathRules: mathRules! } : {}),
      ...(taskScopeEnabled ? { taskResourceRules: [{
        agentId: scopeAgentId, toolId: 'echo.record' as const, action: 'record' as const,
        taskId: scopeTaskId, resourceIds,
      }] } : {}),
    };

    try {
      await createPolicy.mutateAsync({ projectId, document: doc });
    } catch (e: any) { reportError(e); }
  };

  const handleActivatePolicy = async (version: number) => {
    if (!projectId) return;
    try {
      await activatePolicy.mutateAsync({ projectId, version });
    } catch (e: any) { reportError(e); }
  };

  // Execution flow state
  const [proposalPayloadStr, setProposalPayloadStr] = useState('{"message": "Hello World"}');
  const [selectedAgent, setSelectedAgent] = useState('');
  const [selectedTool, setSelectedTool] = useState('');
  
  const [activeProposalState, setActiveProposalState] = useState<GuardianProposal | null>(null);
  const [activeProposalOwnerId, setActiveProposalOwnerId] = useState<string | null>(null);
  const activeProposal = activeProposalOwnerId === authUserId ? activeProposalState : null;
  const [executionResult, setExecutionResult] = useState<any>(null);

  useEffect(() => {
    if (activeProposal && proposalsData?.proposals) {
      const updated = proposalsData.proposals.find(p => p.proposalId === activeProposal.proposalId);
      if (updated) {
        setActiveProposalState(updated);
        if (updated.resultJson) {
          let result = updated.resultJson;
          if (typeof result === 'string') {
            try { result = JSON.parse(result); } catch {}
          }
          setExecutionResult({
            result,
            executionReceiptId: updated.executionReceiptId,
            executionReceiptHash: updated.executionReceiptHash
          });
        }
      }
    }
  }, [proposalsData, activeProposal?.proposalId]);

  useEffect(() => {
    setActiveProposalState(null);
    setActiveProposalOwnerId(null);
    setExecutionResult(null);
    setSelectedAgent('');
    setSelectedTool('');
    setProposalPayloadStr('{"message": "Hello World"}');
    setNewAgentId('');
    setNewToolId('');
    setTaskScopeEnabled(false);
    setMathEnabled(false);
    setMathRulesJson('[]');
    setScopeAgentId('');
    setScopeTaskId('');
    setScopeResources('');
    setSetupOpen(false);
    setActionError(null);
    setActionNotice(null);
  }, [projectId, authUserId]);

  const handleSetupReady = (agentId: string, toolId: string) => {
    setSelectedAgent(agentId);
    setSelectedTool(toolId);
    const spec = toolSpec(toolId);
    if (spec) setProposalPayloadStr(spec.template);
    setActionError(null);
    setActionNotice(`Ready: ${agentId} can propose ${toolId}. Review the payload template, then propose.`);
  };
  const eligibleAgentIds = new Set(readiness.eligibleAgents.map(a => a.agentId));
  const eligibleToolIds = new Set(readiness.eligibleTools.map(t => t.toolId));
  useEffect(() => {
    if (selectedAgent && !eligibleAgentIds.has(selectedAgent) && !activeProposalState) setSelectedAgent('');
    if (selectedTool && !eligibleToolIds.has(selectedTool) && !activeProposalState) setSelectedTool('');
  }, [readiness.eligibleAgents.map(a => a.agentId).join(','), readiness.eligibleTools.map(t => t.toolId).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsedPayload = useMemo(() => {
    try {
      return JSON.parse(proposalPayloadStr);
    } catch {
      return proposalPayloadStr;
    }
  }, [proposalPayloadStr]);

  const handlePropose = async () => {
    if (!projectId || !selectedAgent || !selectedTool) return;
    const action = selectedTool === 'echo.record' ? 'record' : selectedTool === 'nucleus.nc2.roundtrip' ? 'verify' : 'hash';
    const proposalId = `req-${Date.now()}`;
    try {
      const res = await proposeAction.mutateAsync({ projectId, proposalId, agentId: selectedAgent, toolId: selectedTool, action, payload: parsedPayload });
      if (!res?.proposal) throw new Error('The server did not return the created proposal.');
      setActiveProposalOwnerId(authUserId);
      setActiveProposalState(res.proposal);
      setExecutionResult(null);
    } catch (e: any) { reportError(e); }
  };

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!activeProposal) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeProposal]);

  const isLeaseExpired = activeProposal ? new Date(activeProposal.leaseExpiresAt).getTime() <= now : false;
  const proposalApproved = !!activeProposal && !!proposalsData?.proposals.find(
    proposal => proposal.proposalId === activeProposal.proposalId
  )?.approvalGranted;
  const selectedProposalAgent = activeProposal && agentsData?.agents.find(agent => agent.agentId === activeProposal.agentId);
  const selectedProposalTool = activeProposal && toolsData?.tools.find(tool => tool.toolId === activeProposal.toolId);
  const selectedProposalPolicy = activeProposal && policiesData?.policies.find(
    policy => policy.enabled &&
      policy.version === activeProposal.policyVersion &&
      policy.digest === activeProposal.policyDigest
  );
  const qualifiedActionScope = activeProposal
    ? `${activeProposal.toolId}:${activeProposal.action}`
    : '';
  const actionScopeAllowed = !!selectedProposalTool && !!activeProposal &&
    (selectedProposalTool.actionScopes.includes(activeProposal.action) ||
      selectedProposalTool.actionScopes.includes(qualifiedActionScope));
  const policyActionScopes = selectedProposalPolicy && activeProposal
    ? selectedProposalPolicy.document.allowedToolActions[activeProposal.toolId] ?? []
    : [];
  const policyActionAllowed = !!activeProposal &&
    policyActionScopes.includes(activeProposal.action);
  const taskRules = selectedProposalPolicy?.document.taskResourceRules;
  const scopePayload = activeProposal?.payload as { taskId?: string; resourceId?: string } | null;
  const policyTaskScopeAllowed = taskRules === undefined || !!activeProposal && !!scopePayload &&
    taskRules.some(rule => rule.agentId === activeProposal.agentId && rule.toolId === activeProposal.toolId &&
      rule.action === activeProposal.action && rule.taskId === scopePayload.taskId &&
      typeof scopePayload.resourceId === 'string' && rule.resourceIds.includes(scopePayload.resourceId));
  const activeProposalScopeValid = !!activeProposal && !!selectedProposalAgent &&
    selectedProposalAgent.status === 'active' && !!selectedProposalTool &&
    selectedProposalTool.status === 'active' &&
    actionScopeAllowed &&
    !!selectedProposalPolicy &&
    selectedProposalPolicy.document.allowedAgentIds.includes(activeProposal.agentId) &&
    policyActionAllowed && policyTaskScopeAllowed;
  const activeProposalExecutable = !!activeProposal &&
    activeProposal.state === 'pending' &&
    !isLeaseExpired &&
    activeProposalScopeValid;

  const handleApprove = async () => {
    if (!projectId || !activeProposal || !activeProposalExecutable || isLeaseExpired || !approval.allowed) return;
    try {
      const res = await approveAction.mutateAsync({ projectId, proposalId: activeProposal.proposalId, approverEmail });
      const updatedProposal = res?.proposal || res?.approval?.proposal;
      if (updatedProposal) {
        setActiveProposalState(prev => prev?.proposalId === updatedProposal.proposalId ? { ...prev, ...updatedProposal } : prev);
      }
    } catch (e: any) { reportError(e); }
  };

  const handleExecute = async () => {
    if (!projectId || !activeProposal || !activeProposalExecutable ||
        (activeProposal.approvalRequired && !proposalApproved)) return;
    try {
      const res = await executeAction.mutateAsync({ projectId, proposalId: activeProposal.proposalId, leaseId: activeProposal.leaseId, payload: activeProposal.payload });
      setExecutionResult(res);
    } catch (e: any) { reportError(e); }
  };

  const resetFlow = () => {
    setActiveProposalState(null);
    setActiveProposalOwnerId(null);
    setExecutionResult(null);
  };

  const loadProposal = (proposal: GuardianProposal) => {
    setActiveProposalOwnerId(authUserId);
    setActiveProposalState(proposal);
    let restoredResult = proposal.resultJson ?? null;
    if (typeof restoredResult === 'string') {
      try { restoredResult = JSON.parse(restoredResult); } catch {}
    }
    setExecutionResult(restoredResult ? {
      result: restoredResult,
      executionReceiptId: proposal.executionReceiptId,
      executionReceiptHash: proposal.executionReceiptHash
    } : null);
  };

  if (!projectId) {
    return (
      <div className="min-h-screen bg-background pt-24 pb-16 flex items-center justify-center">
        <div className="p-8 rounded-xl border border-border/60 bg-card/10 text-center space-y-4 max-w-sm">
          <ShieldCheck className="w-8 h-8 text-primary mx-auto" />
          <div>
            <h2 className="text-xl font-bold tracking-tight">AI Governor Console</h2>
            <p className="text-sm text-muted-foreground mt-2">Choose an authorized project to access governance rules, limits, and runtime verification.</p>
          </div>
          <div className="text-left">{projectSelect}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pt-24 pb-16 text-foreground">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
                Governance Guardrails
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight mb-2">Guardian Posse AI Governor</h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Propose, approve, and run bounded deterministic tools under an active policy. Every proposal is hash-matched, human-approved by a qualified super admin, and recorded in an exportable receipt chain.
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="min-w-[240px]" data-testid="switch-project">{projectSelect}</div>
            <button
              onClick={() => exportEvidence.mutate({ projectId })}
              disabled={exportEvidence.isPending}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-card border border-border hover:bg-muted/50 transition-colors text-sm font-semibold"
              aria-label="Download Evidence JSON"
            >
              <Download className="w-4 h-4" />
              Download Evidence
            </button>
          </div>
        </div>

        {/* Evidence Verification */}
        <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 flex items-start gap-4">
          <FileJson className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-blue-400">Offline Verification Notice</h3>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-4xl" aria-label="Offline Verification Status">
              Download Evidence exports a <code className="text-xs px-1 rounded bg-black/20 text-blue-300">guardian-governor-v1</code> file with receipts and the chain head. Next step: run the included offline verifier to recompute the SHA-256 chain and confirm each executed payload matches what was approved.
            </p>
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer text-blue-300/80">What this evidence does not prove</summary>
              <p className="mt-1 max-w-4xl">The export is self-contained operational evidence. It is not signed, has no nonrepudiation, is not externally anchored, and is not a certification. Pair it with your own signing or anchoring if those are required.</p>
            </details>
          </div>
        </div>

        {(actionError || actionNotice) && (
          <div role={actionError ? 'alert' : 'status'} data-testid="governor-action-status"
            className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-3 ${actionError ? 'border-red-500/30 bg-red-500/5 text-red-400' : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-500'}`}>
            <span>{actionError ?? actionNotice}</span>
            <button type="button" aria-label="Dismiss" onClick={() => { setActionError(null); setActionNotice(null); }}><X className="w-3 h-3" /></button>
          </div>
        )}

        {projectScope.project && (
          <GovernorSetupDialog key={`${projectId}:${authUserId ?? 'anon'}`} open={setupOpen} onOpenChange={setSetupOpen}
            projectId={projectId} projectLabel={`${projectScope.project.name} #${projectId}`}
            agents={agentsData?.agents} tools={toolsData?.tools} policies={policiesData?.policies} proposals={proposalsData?.proposals}
            sourcesLoading={sourcesLoading} sourcesError={sourcesError} sourcesFetching={sourcesFetching}
            onRetrySources={retrySources} onReady={handleSetupReady} />
        )}

        <SourceChainPanel key={projectId} projectId={projectId} />

        <Tabs defaultValue="runtime" className="w-full space-y-6">
          <TabsList className="bg-card/40 border border-border/50 p-1">
            <TabsTrigger value="runtime" className="text-sm px-6">Execution Runtime</TabsTrigger>
            <TabsTrigger value="registry" className="text-sm px-6">Registry & Scopes</TabsTrigger>
            <TabsTrigger value="policy" className="text-sm px-6">Policy Management</TabsTrigger>
          </TabsList>

          <TabsContent value="runtime" className="m-0 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Propose Action */}
              <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative p-5">
                 <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary/20 to-transparent" />
                 <h2 className="text-sm font-semibold mb-4 flex items-center gap-2"><Play className="w-4 h-4 text-primary"/> Compose Proposal</h2>
                 
                 <GovernorReadinessPanel readiness={readiness} loading={sourcesLoading} error={sourcesError}
                   failedSources={failedSources}
                   onRetry={retrySources} onOpenSetup={() => setSetupOpen(true)} />

                 <div className="space-y-4">
                    <div>
                      <label className="text-xs font-semibold mb-1 block">Select Authorized Agent</label>
                      <select 
                        value={selectedAgent} 
                        onChange={e => setSelectedAgent(e.target.value)}
                        disabled={!!activeProposal}
                        className="w-full px-3 py-2 rounded-lg bg-background border border-border outline-none text-sm disabled:opacity-50"
                      >
                        <option value="">-- Choose Agent --</option>
                        {readiness.eligibleAgents.map(a => (
                          <option key={a.agentId} value={a.agentId}>{a.agentId}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold mb-1 block">Select Tool Scope</label>
                      <select 
                        value={selectedTool} 
                        onChange={e => { setSelectedTool(e.target.value); const spec = toolSpec(e.target.value); if (spec) setProposalPayloadStr(spec.template); }}
                        disabled={!!activeProposal}
                        className="w-full px-3 py-2 rounded-lg bg-background border border-border outline-none text-sm disabled:opacity-50"
                      >
                        <option value="">-- Choose Tool --</option>
                        {readiness.eligibleTools.map(t => (
                          <option key={t.toolId} value={t.toolId}>{t.toolId} (Action: {t.actionScopes.join(', ')})</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold mb-1 block flex justify-between">
                        <span>Payload Data</span>
                        {activeProposal && <span className="text-amber-400 font-mono flex items-center gap-1"><Lock className="w-3 h-3"/> Locked for execution</span>}
                      </label>
                      <textarea
                        value={proposalPayloadStr}
                        onChange={e => setProposalPayloadStr(e.target.value)}
                        disabled={!!activeProposal}
                        className="w-full h-32 px-3 py-2 rounded-lg bg-background border border-border outline-none font-mono text-sm resize-none disabled:opacity-50 disabled:bg-muted/10"
                        placeholder="Enter JSON or text payload..."
                      />
                      {toolSpec(selectedTool) && !activeProposal && <p className="text-[11px] text-muted-foreground mt-1" data-testid="payload-template-note">Template for {selectedTool}: {toolSpec(selectedTool)!.templateNote} Review before proposing; the exact payload hash is what gets approved.</p>}
                    </div>

                    {!activeProposal ? (
                      <button 
                        onClick={handlePropose}
                        disabled={proposeAction.isPending || !selectedAgent || !selectedTool || !proposalPayloadStr || !(policiesData?.policies.some(p => p.enabled))}
                        className="w-full py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
                      >
                        Propose Execution
                      </button>
                    ) : (
                      <button 
                        onClick={resetFlow}
                        className="w-full py-2.5 bg-muted/40 text-foreground border border-border text-sm font-semibold rounded-lg hover:bg-muted/60 transition-colors"
                      >
                         Clear Selection & Start Over
                      </button>
                    )}
                     {activeProposal && (
                       <p className="text-xs text-muted-foreground">
                         Clearing this browser selection does not revoke server authority. Revoke its agent or tool, or activate a replacement policy, to invalidate a pending scope.
                       </p>
                     )}
                 </div>
              </div>

              {/* Lifecycle */}
              <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative p-5">
                 <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500/20 to-transparent" />
                 <h2 className="text-sm font-semibold mb-4 flex items-center gap-2"><Activity className="w-4 h-4 text-blue-400"/> Proposal Lifecycle</h2>
                 
                 {!activeProposal ? (
                   <div className="h-48 flex items-center justify-center text-muted-foreground text-sm border border-dashed border-border/50 rounded-lg">
                     Awaiting action proposal...
                   </div>
                 ) : (
                   <div className="space-y-4">
                     <div className="p-3 bg-background/50 border border-border/60 rounded-lg space-y-2">
                        <div className="flex justify-between text-xs font-mono">
                          <span className="text-muted-foreground">Proposal:</span>
                          <span className="text-foreground">{activeProposal.proposalId}</span>
                        </div>
                        <div className="flex justify-between text-xs font-mono">
                          <span className="text-muted-foreground">Actor / Scope:</span>
                          <span className="text-foreground">{activeProposal.agentId} · {activeProposal.toolId}/{activeProposal.action}</span>
                        </div>
                        <div className="flex justify-between text-xs font-mono">
                          <span className="text-muted-foreground">State:</span>
                          <span className="text-foreground">{activeProposal.state?.toUpperCase() ?? 'UNKNOWN'}</span>
                        </div>
                       <div className="flex justify-between text-xs font-mono">
                         <span className="text-muted-foreground">Lease ID:</span>
                         <span className="text-foreground">{activeProposal.leaseId}</span>
                       </div>
                       <div className="flex justify-between text-xs font-mono">
                         <span className="text-muted-foreground">Expiration:</span>
                          <span className={isLeaseExpired ? "text-red-400" : "text-emerald-400"}>
                           {new Date(activeProposal.leaseExpiresAt).toLocaleTimeString()}
                         </span>
                       </div>
                       <div className="flex justify-between text-xs font-mono">
                         <span className="text-muted-foreground">Policy Digest:</span>
                         <span className="text-blue-400 truncate max-w-[200px]" title={activeProposal.policyDigest}>{activeProposal.policyDigest}</span>
                       </div>
                       <div className="flex justify-between text-xs font-mono">
                         <span className="text-muted-foreground">Payload Hash:</span>
                         <span className="text-amber-400 truncate max-w-[200px]" title={activeProposal.payloadHash}>{activeProposal.payloadHash}</span>
                       </div>
                     </div>

                      {activeProposal.approvalRequired && !proposalApproved && !executionResult && activeProposal.state === 'pending' && (
                       <div className={`p-4 border rounded-lg space-y-3 ${isLeaseExpired ? 'border-red-500/30 bg-red-500/5' : 'border-amber-500/30 bg-amber-500/5'}`} data-testid="approval-step">
                         <div className={`flex items-center gap-2 text-sm font-semibold ${isLeaseExpired ? 'text-red-400' : 'text-amber-400'}`}>
                           {isLeaseExpired ? <AlertTriangle className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                           <span>{isLeaseExpired ? 'Lease Expired' : 'Human Approval Required'}</span>
                         </div>
                         <p className={`text-xs leading-relaxed ${isLeaseExpired ? 'text-red-400/80' : 'text-muted-foreground'}`}>
                           {isLeaseExpired 
                             ? 'The lease for this proposal has expired. You must compose a new proposal.'
                              : <>Policy v{activeProposal.policyVersion} mandates explicit approval for <strong className="text-foreground">{activeProposal.agentId} · {activeProposal.toolId}/{activeProposal.action}</strong>. Confirm this payload hash matches your intent: <strong className="font-mono text-foreground">{activeProposal.payloadHash.substring(0, 16)}...</strong>.</>}
                         </p>
                          {!activeProposalScopeValid && <p className="text-xs text-red-400">The actor, tool scope, or active policy no longer matches this proposal.</p>}
                         <div className="space-y-1" data-testid="governor-approver">
                           <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Approver (qualified super admin)</div>
                           <ApproverSelect ctx={govCtx.data} value={approverEmail} onChange={setApproverEmail} />
                         </div>
                         <button 
                           onClick={handleApprove}
                            disabled={approveAction.isPending || isLeaseExpired || !activeProposalScopeValid || !approval.allowed}
                           className={`w-full py-2 text-white text-sm font-semibold rounded-md transition-colors ${
                             isLeaseExpired 
                               ? 'bg-red-500/50 cursor-not-allowed opacity-50' 
                               : 'bg-amber-500 hover:bg-amber-600'
                           }`}
                         >
                           {approveAction.isPending ? 'Authorizing...' : isLeaseExpired ? 'Expired' : 'Authorize Payload'}
                         </button>
                       </div>
                     )}

                      {(proposalApproved || !activeProposal.approvalRequired) && !executionResult && activeProposal.state === 'pending' && (
                       <div className={`p-4 border rounded-lg space-y-3 ${isLeaseExpired ? 'border-red-500/30 bg-red-500/5' : 'border-emerald-500/30 bg-emerald-500/5'}`}>
                         <div className={`flex items-center gap-2 text-sm font-semibold ${isLeaseExpired ? 'text-red-400' : 'text-emerald-400'}`}>
                           {isLeaseExpired ? <AlertTriangle className="w-4 h-4" /> : <CheckSquare className="w-4 h-4" />}
                            {isLeaseExpired ? 'Lease Expired' : 'Ready to Submit'}
                         </div>
                         <p className={`text-xs leading-relaxed ${isLeaseExpired ? 'text-red-400/80' : 'text-emerald-400/80'}`}>
                           {isLeaseExpired 
                             ? 'The lease for this proposal has expired. You must compose a new proposal.'
                              : 'Latest server-backed proposal, approval, scope, and policy data indicate eligibility to submit. The server revalidates eligibility and the exact-match hash; execution uses the stored proposal payload.'}
                         </p>
                          {!activeProposalScopeValid && <p className="text-xs text-red-400">Execution is disabled because the actor, exact tool scope, or matching active policy changed.</p>}
                         <button 
                           onClick={handleExecute}
                            disabled={executeAction.isPending || !activeProposalExecutable}
                           className={`w-full py-2 text-white text-sm font-semibold rounded-md transition-colors ${
                              !activeProposalExecutable
                               ? 'bg-red-500/50 cursor-not-allowed opacity-50' 
                               : 'bg-emerald-500 hover:bg-emerald-600'
                           }`}
                         >
                            {executeAction.isPending ? 'Executing...' : isLeaseExpired ? 'Expired' : !activeProposalScopeValid ? 'Scope or Policy Changed' : activeProposal.state !== 'pending' ? 'Proposal Not Pending' : 'Execute Authorized Action'}
                         </button>
                       </div>
                     )}

                      {activeProposal.state !== 'pending' && !executionResult && (
                        <div className="p-4 border border-border/60 bg-background/40 rounded-lg text-sm">
                          Proposal is terminal ({activeProposal.state}). It can be inspected here but not approved or executed.
                        </div>
                      )}

                     {executionResult && (
                       <div className="p-4 border border-blue-500/30 bg-blue-500/5 rounded-lg space-y-3">
                         {executionResult.operationBindingDigest && <div className="space-y-1 text-xs text-muted-foreground">
                           <p className="break-all">Operation binding: {executionResult.operationBindingDigest}</p>
                           <p>{executionResult.veriGateProjection === 'recorded_not_independently_verified'
                             ? 'VeriGate projection recorded; independent receipt verification remains pending.'
                             : 'VeriGate projection not recorded. The Governor execution receipt remains the primary record; no complete cross-system chain is claimed.'}</p>
                         </div>}
                         <div className="flex items-center gap-2 text-blue-400 text-sm font-semibold">
                            <CheckCircle2 className="w-4 h-4" /> Execution Endpoint Response
                         </div>
                         {(executionResult.executionReceiptId || executionResult.executionReceiptHash) && (
                           <div className="flex flex-col gap-1 text-[10px] font-mono text-blue-300/80 mb-2">
                             {executionResult.executionReceiptId && <div>Receipt ID: {executionResult.executionReceiptId}</div>}
                             {executionResult.executionReceiptHash && <div className="truncate" title={executionResult.executionReceiptHash}>Hash: {executionResult.executionReceiptHash}</div>}
                           </div>
                         )}
                         <div className="p-3 bg-black/20 rounded-lg overflow-auto max-h-32 text-xs font-mono text-blue-300">
                           {JSON.stringify(executionResult.result || executionResult, null, 2)}
                         </div>
                       </div>
                     )}
                   </div>
                 )}
              </div>

            </div>

            {/* Recent Actions History */}
            <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative p-5">
               <h2 className="text-sm font-semibold mb-4">Recent Proposals</h2>
               {proposalsLoading ? <div className="text-sm text-muted-foreground">Loading...</div> : !proposalsData?.proposals.length ? <div className="text-sm text-muted-foreground">No recent proposals.</div> : (
                  <div className="divide-y divide-border/40 max-h-64 overflow-y-auto pr-2">
                    {proposalsData?.proposals.map(prop => (
                       <div key={prop.id} className="py-3 flex items-center justify-between text-sm">
                         <div>
                           <div className="font-mono text-xs">{prop.proposalId}</div>
                           <div className="text-[10px] text-muted-foreground">{prop.agentId} • {prop.toolId} ({prop.action})</div>
                            {prop.executionReceiptId && <div className="text-[10px] text-muted-foreground">Receipt: {prop.executionReceiptId}</div>}
                         </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={`text-[10px] ${prop.state === 'executed' ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' : prop.state === 'executing' ? 'text-blue-400 border-blue-500/30 bg-blue-500/10' : prop.state === 'pending' ? 'text-amber-400 border-amber-500/30 bg-amber-500/10' : prop.state === 'failed' || prop.state === 'invalidated' || prop.state === 'denied' || prop.state === 'expired' ? 'text-red-400 border-red-500/30 bg-red-500/10' : 'text-muted-foreground bg-muted/30 border-border/50'}`}>
                              {prop.state.toUpperCase()}
                            </Badge>
                            <button onClick={() => loadProposal(prop)} className="text-xs text-primary hover:underline">
                              {prop.state === 'pending' ? 'Resume' : 'Inspect'}
                            </button>
                          </div>
                       </div>
                    ))}
                  </div>
               )}
            </div>
          </TabsContent>

          <TabsContent value="registry" className="m-0 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Agents */}
              <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative">
                 <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between">
                   <h2 className="text-sm font-semibold tracking-wide">Registered Agents</h2>
                   <Badge variant="outline" className="text-[10px] bg-background">{agentsData?.agents.length ?? 0} total</Badge>
                 </div>
                 
                 <p className="px-5 pt-4 text-xs text-muted-foreground">NC2 roundtrip uses a fixed public sample on this API host. Register the tool, include it in a basic policy snapshot, then propose, authorize and execute it. Exact encoder, decoder and profile hashes are bound to the Governor execution and VeriGate projection. This is not native hardware or Full-mode codebook acceptance.</p>
                 <div className="p-5 border-b border-border/40 bg-card/10 flex gap-2">
                   <input 
                     value={newAgentId}
                     onChange={e => setNewAgentId(e.target.value)}
                     placeholder="e.g. support-bot-v2"
                     className="flex-1 px-3 py-1.5 text-sm rounded bg-background border border-border outline-none"
                   />
                   <button 
                     onClick={handleCreateAgent}
                     disabled={createAgent.isPending || !newAgentId}
                     className="px-3 py-1.5 bg-primary text-primary-foreground text-sm font-medium rounded hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5"
                   >
                     <Plus className="w-4 h-4"/> Register
                   </button>
                 </div>

                 <div className="p-0 divide-y divide-border/40 max-h-[300px] overflow-auto">
                   {agentsLoading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading agents...</div> : agentsData?.agents.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No agents registered.</div> : agentsData?.agents.map(a => (
                     <div key={a.id} className="p-4 flex items-center justify-between hover:bg-card/40 transition-colors">
                       <div>
                         <div className="flex items-center gap-2 mb-1">
                           <span className="font-mono text-sm font-bold text-foreground">{a.agentId}</span>
                           <Badge variant="outline" className={`text-[9px] px-1.5 py-0 rounded font-mono ${a.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-red-500/10 text-red-400 border-red-500/30'}`}>{a.status}</Badge>
                         </div>
                         <div className="text-[10px] text-muted-foreground">Registered: {new Date(a.createdAt).toLocaleString()}</div>
                       </div>
                       {a.status === 'active' && (
                         <button onClick={() => handleRevokeAgent(a.agentId)} disabled={revokeAgent.isPending} className="p-1.5 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 rounded transition-colors" title="Revoke Agent">
                           <X className="w-4 h-4"/>
                         </button>
                       )}
                     </div>
                   ))}
                 </div>
              </div>

              {/* Tools */}
              <div className="rounded-xl border border-border/60 bg-card/10 overflow-hidden relative">
                 <div className="p-5 border-b border-border/40 bg-card/30 flex items-center justify-between">
                   <h2 className="text-sm font-semibold tracking-wide">Deterministic Tools</h2>
                   <Badge variant="outline" className="text-[10px] bg-background">{toolsData?.tools.length ?? 0} total</Badge>
                 </div>
                 
                 <div className="p-5 border-b border-border/40 bg-card/10 flex gap-2">
                   <select 
                     value={newToolId}
                     onChange={e => setNewToolId(e.target.value as any)}
                     className="flex-1 px-3 py-1.5 text-sm rounded bg-background border border-border outline-none"
                   >
                     <option value="">-- Select v1 Tool --</option>
                     <option value="echo.record">echo.record (Action: record)</option>
                     <option value="hash.sha256">hash.sha256 (Action: hash)</option>
                     <option value="nucleus.nc2.roundtrip">nucleus.nc2.roundtrip (Action: verify; public sample only)</option>
                   </select>
                   <button 
                     onClick={handleCreateTool}
                     disabled={createTool.isPending || !newToolId}
                     className="px-3 py-1.5 bg-primary text-primary-foreground text-sm font-medium rounded hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5"
                   >
                     <Plus className="w-4 h-4"/> Register
                   </button>
                 </div>

                 <div className="p-0 divide-y divide-border/40 max-h-[300px] overflow-auto">
                   {toolsLoading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading tools...</div> : toolsData?.tools.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No tools registered.</div> : toolsData?.tools.map(t => (
                     <div key={t.id} className="p-4 flex flex-col gap-2 hover:bg-card/40 transition-colors">
                       <div className="flex items-center justify-between">
                         <div className="flex items-center gap-2">
                           <span className="font-mono text-sm font-bold text-foreground">{t.toolId}</span>
                           <Badge variant="outline" className={`text-[9px] px-1.5 py-0 rounded font-mono ${t.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-red-500/10 text-red-400 border-red-500/30'}`}>{t.status}</Badge>
                         </div>
                         {t.status === 'active' && (
                           <button onClick={() => handleRevokeTool(t.toolId)} disabled={revokeTool.isPending} className="p-1.5 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 rounded transition-colors" title="Revoke Tool">
                             <X className="w-4 h-4"/>
                           </button>
                         )}
                       </div>
                       <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                         <span>Scopes:</span>
                         {t.actionScopes.map(s => <span key={s} className="px-1.5 py-0.5 bg-background border border-border/50 rounded">{s}</span>)}
                       </div>
                     </div>
                   ))}
                 </div>
              </div>

            </div>
          </TabsContent>

          <TabsContent value="policy" className="m-0 space-y-6">
             <section className="rounded-xl border border-border bg-card p-5 space-y-3">
               <label className="flex items-center gap-2 font-medium">
                 <input type="checkbox" checked={mathEnabled} onChange={event => setMathEnabled(event.target.checked)} />
                 Require engineering-math constraints
               </label>
               <p className="text-sm text-muted-foreground">
                 Policy-bound, exact fixed-point linear bounds are rechecked before proposal, approval and deterministic execution.
                 These checks validate supplied numbers, not their source authenticity or engineering approval. No host actions are enabled.
               </p>
               {mathEnabled && <>
                 <label htmlFor="engineering-math-rules" className="block text-sm">Engineering-math rules (JSON array)</label>
                 <textarea id="engineering-math-rules" value={mathRulesJson}
                   onChange={event => setMathRulesJson(event.target.value)}
                   className="w-full min-h-36 rounded border border-border bg-background p-3 font-mono text-xs" />
                 {!mathRules && <p role="alert">Enter a valid JSON array. The server validates every constraint before saving.</p>}
                 <p className="text-xs text-muted-foreground">An empty array denies every action. Values and coefficients must be decimal strings with at most six decimal places; units must match exactly. Saving creates a draft; activation is separate.</p>
                 <details className="text-xs"><summary>Illustrative rule and payload — not an approved engineering basis</summary>
                   <pre className="whitespace-pre-wrap mt-2">{JSON.stringify([{
                     toolId: 'echo.record', action: 'record', constraints: [{
                       id: 'load-bound', unit: 'kN', terms: [{ metric: 'load', coefficient: '1' }], min: '0', max: '100',
                     }],
                   }], null, 2)}</pre>
                   <pre className="whitespace-pre-wrap mt-2">{'{"measurements":{"load":{"value":"80","unit":"kN"}}}'}</pre>
                 </details>
               </>}
             </section>
             <TaskScopePolicyFields enabled={taskScopeEnabled} agentId={scopeAgentId} taskId={scopeTaskId}
               resources={scopeResources} agents={agentsData?.agents.filter(agent => agent.status === 'active').map(agent => agent.agentId) ?? []}
               onEnabled={setTaskScopeEnabled} onAgent={setScopeAgentId} onTask={setScopeTaskId} onResources={setScopeResources} />
             
             {/* Policy Actions */}
             <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 bg-card/30">
               <div>
                 <h3 className="text-sm font-semibold">Active Policy Framework</h3>
                 <p className="text-xs text-muted-foreground mt-1">Policies govern which agents can use which tools, and whether human approval is required.</p>
               </div>
               <button 
                 onClick={handleCreatePolicy}
                 disabled={createPolicy.isPending || (taskScopeEnabled && !taskScopeReady) || (mathEnabled && !mathRules)}
                 className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2"
               >
                 <Plus className="w-4 h-4"/> Snapshot New Policy
               </button>
             </div>

             {/* Policy List */}
             <div className="space-y-4">
               {policiesLoading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading policies...</div> : policiesData?.policies.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground border border-border/60 rounded-xl">No policies exist. Snapshot one based on current active agents and tools.</div> : (
                 policiesData?.policies.map(p => (
                   <div key={p.id} className="rounded-xl border border-border/60 bg-card/10 overflow-hidden">
                     <TaskResourcePolicySummary rules={p.document.taskResourceRules} />
                     <p className="text-xs text-muted-foreground">{p.document.engineeringMathRules === undefined
                       ? 'Engineering math: not required by this legacy policy.'
                       : `Engineering math: ${p.document.engineeringMathRules.length} rule group(s); empty denies all. Checks supplied values only.`}</p>
                     {p.document.engineeringMathRules !== undefined && <details className="text-xs mt-2">
                       <summary>Exact engineering constraints in this policy snapshot</summary>
                       <pre className="whitespace-pre-wrap">{JSON.stringify(p.document.engineeringMathRules, null, 2)}</pre>
                     </details>}
                     <div className="p-4 border-b border-border/40 bg-card/30 flex items-center justify-between">
                       <div className="flex items-center gap-3">
                         <Badge variant="outline" className="font-mono text-[10px] bg-background">v{p.version}</Badge>
                         <span className="font-mono text-xs text-muted-foreground">{p.digest}</span>
                       </div>
                       {p.enabled ? (
                         <Badge variant="outline" className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                           ACTIVE
                         </Badge>
                       ) : (
                         <div className="flex items-center gap-2">
                           <Badge variant="outline" className="text-[10px] px-2 py-0.5 rounded bg-muted/30 text-muted-foreground border-border/50">
                             INACTIVE
                           </Badge>
                           <button 
                             onClick={() => handleActivatePolicy(p.version)}
                             disabled={activatePolicy.isPending}
                             className="text-[10px] px-3 py-1 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 rounded border border-emerald-500/30 transition-colors disabled:opacity-50"
                           >
                             Activate
                           </button>
                         </div>
                       )}
                     </div>
                     <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                       <div className="space-y-2">
                         <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Allowed Agents</div>
                         <div className="flex flex-wrap gap-1">
                           {p.document.allowedAgentIds.length === 0 ? <span className="text-xs text-muted-foreground italic">None</span> : p.document.allowedAgentIds.map(a => <Badge key={a} variant="outline" className="text-[10px] font-mono">{a}</Badge>)}
                         </div>
                       </div>
                       <div className="space-y-2">
                         <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Risk Matrix</div>
                         <div className="flex flex-col gap-1.5">
                           {Object.entries(p.document.riskByAction).map(([action, risk]) => (
                             <div key={action} className="flex justify-between text-xs font-mono bg-background/50 px-2 py-1 rounded border border-border/50">
                               <span>{action}</span>
                               <span className={risk === 'high' || risk === 'critical' ? 'text-red-400' : risk === 'medium' ? 'text-amber-400' : 'text-emerald-400'}>{risk}</span>
                             </div>
                           ))}
                         </div>
                       </div>
                       <div className="space-y-2">
                         <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Approval Rules</div>
                         <div className="flex flex-col gap-1.5">
                           {Object.entries(p.document.approvalRequired).map(([action, req]) => (
                             <div key={action} className="flex items-center gap-2 text-xs font-mono bg-background/50 px-2 py-1 rounded border border-border/50">
                               {req ? <ShieldAlert className="w-3.5 h-3.5 text-amber-400"/> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400"/>}
                               <span>{action}</span>
                             </div>
                           ))}
                         </div>
                       </div>
                       <div className="space-y-2">
                         <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Constraints</div>
                         <div className="flex flex-col gap-1.5 text-xs font-mono">
                           <div className="flex justify-between bg-background/50 px-2 py-1 rounded border border-border/50">
                             <span className="text-muted-foreground">Max Payload</span>
                             <span>{(p.document.maxPayloadBytes / 1024).toFixed(0)} KB</span>
                           </div>
                         </div>
                       </div>
                     </div>
                   </div>
                 ))
               )}
             </div>

          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
