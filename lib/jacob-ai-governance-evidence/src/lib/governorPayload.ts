import type { GuardianPolicy } from '@/hooks/use-guardian-governor';
import { toolSpec } from './governorSetup';

export interface PayloadProject {
  id: number;
  name: string;
  address?: string | null;
  clientName?: string | null;
  status?: string;
  photoCount?: number;
  overallCompletion?: number | null;
  lastUpdateDate?: string | null;
}

export function payloadByteLength(value: string) {
  let payload: unknown;
  try { payload = JSON.parse(value); } catch { payload = value; }
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}

/** Client draft only. These fields never substitute for server-owned authorization. */
export function buildProjectPayload(
  project: PayloadProject | null, agentId: string, toolId: string,
  policy: GuardianPolicy | null, detailsAvailable = false,
) {
  if (toolId === 'nucleus.nc2.roundtrip') return toolSpec(toolId)!.template;
  const action = toolSpec(toolId)?.action ?? null;
  const taskRules = (policy?.document.taskResourceRules ?? [])
    .filter(rule => rule.agentId === agentId && rule.toolId === toolId && rule.action === action);
  const uniqueTask = taskRules.length === 1 ? taskRules[0] : null;
  const draft = {
    schemaVersion: 'gp.governor.project-input-draft.v1',
    reviewStatus: 'draft_not_approved',
    project: {
      id: project?.id ?? null, name: project?.name ?? null,
      clientName: detailsAvailable ? project?.clientName ?? null : null,
      address: detailsAvailable ? project?.address ?? null : null,
      recordedStatus: detailsAvailable ? project?.status ?? null : null,
      reportedCompletionPercent: detailsAvailable ? project?.overallCompletion ?? null : null,
      recordedPhotoCount: detailsAvailable ? project?.photoCount ?? null : null,
      lastProjectUpdate: detailsAvailable ? project?.lastUpdateDate ?? null : null,
      provenance: {
        identitySource: project ? 'authorized_project_selection' : 'no_project_selected',
        detailsSource: detailsAvailable ? 'authenticated_project_api' : 'not_available',
        interpretation: 'Recorded project inputs, not verified site conditions or approved engineering basis.',
      },
    },
    requestedAction: {
      agentId: agentId || null, toolId: toolId || null, action,
      purpose: toolId === 'hash.sha256'
        ? 'Hash this supplied project-review text; do not infer its authenticity.'
        : 'Record this project-scoped input packet for review; do not dispatch external actions.',
    },
    taskId: uniqueTask?.taskId ?? null,
    resourceId: uniqueTask?.resourceIds.length === 1 ? uniqueTask.resourceIds[0] : null,
    task: {
      objective: null, requestedDeliverable: null, scopeBoundary: null,
      inScope: [], outOfScope: [], acceptanceCriteria: [],
      policyTaskOptions: taskRules.map(rule => ({ taskId: rule.taskId, resourceIds: rule.resourceIds })),
      instruction: 'Supply the actual task and choose one permitted taskId/resourceId where policy requires them. Options are not permission to access resources.',
    },
    projectInputs: {
      approvedSourceReferences: [], documentRevisionReferences: [],
      quantities: [], observations: [], assumptions: [], exclusions: [],
      missingInputs: [
        'Task objective, deliverable and acceptance criteria',
        'Owner-approved source references and applicable revisions',
        'Required quantities, units, tolerances and engineering basis',
        ...(!detailsAvailable ? ['Project details were not available from the authenticated project API'] : []),
      ],
      instruction: 'Populate from approved project inputs only. Empty values mean not supplied; never invent measurements, approvals or evidence.',
    },
    engineeringReview: {
      inputValues: {}, units: {}, tolerances: {}, basisReferences: [],
      configuredPolicyRules: policy?.document.engineeringMathRules ?? [],
      calculationStatus: 'not_run',
      sourceAuthenticityStatus: 'not_verified',
      instruction: 'Configured arithmetic constraints are not site-basis approval, calibration or regulatory acceptance.',
    },
    policySnapshot: {
      version: policy?.version ?? null, digest: policy?.digest ?? null,
      approvalRequiredForAction: action ? policy?.document.approvalRequired[action] ?? null : null,
      maxPayloadBytes: policy?.document.maxPayloadBytes ?? null,
      interpretation: 'Draft context only. The server revalidates current project, agent, action, policy, exact payload and approval.',
    },
    requestedSafeguards: {
      externalDispatchRequested: false, equipmentControlRequested: false,
      rawDocumentTransferRequested: false, credentialInclusionRequested: false,
      instruction: 'These are draft intentions, not proof of enforcement. Do not paste secrets or unapproved sensitive content.',
    },
    expectedOutputs: {
      requestedSummary: null, unresolvedQuestions: [],
      checksPerformed: [], evidenceReferences: [],
      executionStatus: 'not_run', receiptStatus: 'not_issued',
      instruction: 'Describe requested outputs; do not prefill successful checks, signatures or certificate claims.',
    },
    humanReviewChecklist: [
      'Confirm selected project and intended agent/tool/action.',
      'Complete task scope and exact permitted resource when required.',
      'Check source provenance, revisions, assumptions, values and units.',
      'Remove unapproved sensitive information and credentials.',
      'Review the exact final payload before proposing; approval and execution remain separate.',
    ],
  };
  const text = JSON.stringify(draft, null, 2);
  // The hashing adapter accepts a string, not an object.
  return toolId === 'hash.sha256' ? JSON.stringify(text) : text;
}
