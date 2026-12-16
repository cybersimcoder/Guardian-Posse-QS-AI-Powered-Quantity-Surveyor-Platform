import type { GuardianAgent, GuardianTool, GuardianPolicy, GuardianProposal } from '@/hooks/use-guardian-governor';

export type SupportedToolId = 'echo.record' | 'hash.sha256' | 'nucleus.nc2.roundtrip';

export interface SupportedTool {
  toolId: SupportedToolId;
  action: string;
  risk: 'low' | 'medium';
  label: string;
  summary: string;
  /** Payload template text shown in the composer; always reviewed by a human before proposing. */
  template: string;
  templateNote: string;
}

/** Only bounded deterministic adapters the server executes. Nothing else is offered. */
export const SUPPORTED_TOOLS: SupportedTool[] = [
  { toolId: 'echo.record', action: 'record', risk: 'medium', label: 'Echo record',
    summary: 'Records the exact approved JSON payload into the receipt chain.',
    template: '{\n  "message": "Readiness check from the governor console"\n}',
    templateNote: 'Any JSON. Recorded as-is after approval.' },
  { toolId: 'hash.sha256', action: 'hash', risk: 'low', label: 'SHA-256 hash',
    summary: 'Returns the SHA-256 of a supplied text string.',
    template: '"text to hash"',
    templateNote: 'Must be a JSON string (quoted). Objects and numbers are rejected by the adapter.' },
  { toolId: 'nucleus.nc2.roundtrip', action: 'verify', risk: 'low', label: 'Nucleus NC2 round-trip probe',
    summary: 'Runs the public NC2 round-trip probe sample.',
    template: '{"sampleId":"gp-nc2-public-probe-v1"}',
    templateNote: 'Only the published probe sample is accepted.' },
];

export const toolSpec = (toolId: string) => SUPPORTED_TOOLS.find(t => t.toolId === toolId) ?? null;
export const AGENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/;

const toolHasScope = (tool: GuardianTool, action: string) =>
  tool.actionScopes.includes(action) || tool.actionScopes.includes(`${tool.toolId}:${action}`);

export interface Readiness {
  activePolicy: GuardianPolicy | null;
  eligibleAgents: GuardianAgent[];
  eligibleTools: GuardianTool[];
  missing: ('agent' | 'tool' | 'policy')[];
  ready: boolean;
}

/** Eligible = active registry row AND allowed by the single active policy. */
export function assessReadiness(agents: GuardianAgent[] = [], tools: GuardianTool[] = [], policies: GuardianPolicy[] = []): Readiness {
  const activePolicy = policies.find(p => p.enabled) ?? null;
  const activeAgents = agents.filter(a => a.status === 'active');
  const activeTools = tools.filter(t => t.status === 'active' && toolSpec(t.toolId) && toolHasScope(t, toolSpec(t.toolId)!.action));
  const eligibleAgents = activePolicy ? activeAgents.filter(a => activePolicy.document.allowedAgentIds.includes(a.agentId)) : [];
  const eligibleTools = activePolicy ? activeTools.filter(t => (activePolicy.document.allowedToolActions[t.toolId] ?? []).includes(toolSpec(t.toolId)!.action)) : [];
  const missing: Readiness['missing'] = [];
  if (activeAgents.length === 0) missing.push('agent');
  if (activeTools.length === 0) missing.push('tool');
  if (!activePolicy || eligibleAgents.length === 0 || eligibleTools.length === 0) missing.push('policy');
  return { activePolicy, eligibleAgents, eligibleTools, missing, ready: missing.length === 0 };
}

/** Setup policy: only the chosen agent and tools; every action requires human approval. */
export function buildSetupPolicyDocument(agentId: string, toolIds: SupportedToolId[]): GuardianPolicy['document'] {
  const allowedToolActions: Record<string, string[]> = {};
  const riskByAction: GuardianPolicy['document']['riskByAction'] = {};
  const approvalRequired: Record<string, boolean> = {};
  for (const id of toolIds) {
    const spec = toolSpec(id)!;
    allowedToolActions[id] = [spec.action];
    riskByAction[spec.action] = spec.risk;
    approvalRequired[spec.action] = true;
  }
  return { allowedAgentIds: [agentId], allowedToolActions, riskByAction, approvalRequired, maxPayloadBytes: 1048576 };
}

/** Existing (inactive or active) policy that covers the chosen agent and every chosen tool action. */
export function policyCovers(policy: GuardianPolicy, agentId: string, toolIds: SupportedToolId[]) {
  return policy.document.allowedAgentIds.includes(agentId)
    && toolIds.every(id => (policy.document.allowedToolActions[id] ?? []).includes(toolSpec(id)!.action));
}

/** Server invalidates pending proposals whose policy version/digest differ from the activated one. */
export function pendingInvalidatedBy(target: Pick<GuardianPolicy, 'version' | 'digest'>, proposals: GuardianProposal[] = []) {
  return proposals.filter(p => p.state === 'pending' && (p.policyVersion !== target.version || p.policyDigest !== target.digest));
}

export type AgentChoice =
  | { kind: 'reuse'; agentId: string }
  | { kind: 'register'; agentId: string };

/** Classifies a typed agent id against the registry; revoked identities are never reused or re-registered. */
export function classifyAgentId(agentId: string, agents: GuardianAgent[] = []):
  { ok: true; choice: AgentChoice } | { ok: false; error: string } {
  const id = agentId.trim();
  if (!id) return { ok: false, error: 'Enter a logical agent ID.' };
  if (!AGENT_ID_PATTERN.test(id)) return { ok: false, error: 'Use letters, digits, and . _ : - (max 120, must start with a letter or digit).' };
  const rows = agents.filter(a => a.agentId === id);
  if (rows.some(a => a.status === 'active')) return { ok: true, choice: { kind: 'reuse', agentId: id } };
  if (rows.some(a => a.status === 'revoked')) return { ok: false, error: `${id} was revoked and cannot be reused. Choose a new ID.` };
  return { ok: true, choice: { kind: 'register', agentId: id } };
}

export type ToolPlan = { toolId: SupportedToolId; status: 'reuse' | 'register' | 'blocked'; reason?: string };

export function planTools(toolIds: SupportedToolId[], tools: GuardianTool[] = []): ToolPlan[] {
  return toolIds.map(toolId => {
    const rows = tools.filter(t => t.toolId === toolId);
    const active = rows.find(t => t.status === 'active');
    if (active) return toolHasScope(active, toolSpec(toolId)!.action)
      ? { toolId, status: 'reuse' as const }
      : { toolId, status: 'blocked' as const, reason: 'Registered without the required action scope.' };
    if (rows.some(t => t.status === 'revoked')) return { toolId, status: 'blocked' as const, reason: 'Revoked in this project; it will not be re-registered.' };
    return { toolId, status: 'register' as const };
  });
}

/** Stable, editable default logical agent ID for a project (no write implied). */
export const suggestedAgentId = (projectId: number) => `project-${projectId}-governor-agent`;

export interface BoundChange { text: string; weakens: boolean }

/** Every bound difference from the currently active policy to the target, flagging loosened limits. */
export function policyBoundChanges(active: GuardianPolicy | null, target: GuardianPolicy): BoundChange[] {
  if (!active) return [];
  const a = active.document, t = target.document;
  const out: BoundChange[] = [];
  const removedAgents = a.allowedAgentIds.filter(x => !t.allowedAgentIds.includes(x));
  const addedAgents = t.allowedAgentIds.filter(x => !a.allowedAgentIds.includes(x));
  if (removedAgents.length) out.push({ text: `Agents no longer allowed: ${removedAgents.join(', ')}`, weakens: false });
  if (addedAgents.length) out.push({ text: `Agents newly allowed: ${addedAgents.join(', ')}`, weakens: true });
  const pairs = (d: GuardianPolicy['document']) => Object.entries(d.allowedToolActions).flatMap(([tool, acts]) => acts.map(x => `${tool}/${x}`));
  const ap = pairs(a), tp = pairs(t);
  const removedPairs = ap.filter(x => !tp.includes(x)), addedPairs = tp.filter(x => !ap.includes(x));
  if (removedPairs.length) out.push({ text: `Tool actions no longer allowed: ${removedPairs.join(', ')}`, weakens: false });
  if (addedPairs.length) out.push({ text: `Tool actions newly allowed: ${addedPairs.join(', ')}`, weakens: true });
  for (const act of new Set([...Object.keys(a.approvalRequired), ...Object.keys(t.approvalRequired)])) {
    const was = a.approvalRequired[act], now = t.approvalRequired[act];
    if (was === true && now !== true) out.push({ text: `Human approval no longer required for ${act}`, weakens: true });
    if (was !== true && now === true) out.push({ text: `Human approval now required for ${act}`, weakens: false });
  }
  for (const act of new Set([...Object.keys(a.riskByAction), ...Object.keys(t.riskByAction)])) {
    if (a.riskByAction[act] && t.riskByAction[act] && a.riskByAction[act] !== t.riskByAction[act]) out.push({ text: `Risk for ${act}: ${a.riskByAction[act]} to ${t.riskByAction[act]}`, weakens: false });
  }
  if (a.maxPayloadBytes !== t.maxPayloadBytes) out.push({ text: `Max payload: ${a.maxPayloadBytes} to ${t.maxPayloadBytes} bytes`, weakens: t.maxPayloadBytes > a.maxPayloadBytes });
  const am = a.engineeringMathRules?.length ?? 0, tm = t.engineeringMathRules?.length ?? 0;
  if (am > 0 && tm === 0) out.push({ text: `Engineering-math constraints removed (${am} rule(s) in v${active.version})`, weakens: true });
  else if (am !== tm || JSON.stringify(a.engineeringMathRules ?? []) !== JSON.stringify(t.engineeringMathRules ?? [])) if (am || tm) out.push({ text: `Engineering-math constraints changed (${am} to ${tm} rule(s))`, weakens: tm < am });
  const ar = a.taskResourceRules?.length ?? 0, tr = t.taskResourceRules?.length ?? 0;
  if (ar > 0 && tr === 0) out.push({ text: `Task/resource scope removed (${ar} rule(s) in v${active.version}); proposals would no longer need an approved taskId/resourceId`, weakens: true });
  else if (JSON.stringify(a.taskResourceRules ?? []) !== JSON.stringify(t.taskResourceRules ?? [])) if (ar || tr) out.push({ text: `Task/resource scope changed (${ar} to ${tr} rule(s))`, weakens: tr < ar });
  return out;
}

/** Payload guidance for advanced constraints in the active policy. */
export function constraintGuidance(policy: GuardianPolicy | null): string[] {
  if (!policy) return [];
  const g: string[] = [];
  const tr = policy.document.taskResourceRules ?? [];
  if (tr.length) g.push(`Task/resource scope: echo.record payloads must include an approved taskId and resourceId (${tr.map(r => `${r.agentId} task ${r.taskId}`).join('; ')}).`);
  if ((policy.document.engineeringMathRules ?? []).length) g.push('Engineering-math constraints: payloads must carry metrics that satisfy the policy rules, or the server denies the proposal.');
  return g;
}
