import { describe, expect, it } from 'vitest';
import { buildProjectPayload, payloadByteLength } from '../lib/governorPayload';
import type { GuardianPolicy } from '@/hooks/use-guardian-governor';

const project = { id: 42, name: 'Owner project', clientName: 'Recorded client', address: 'Recorded site', status: 'active', photoCount: 0, overallCompletion: 0 };
const policy: GuardianPolicy = {
  id: 1, projectId: 42, version: 2, digest: 'actual-policy-digest', enabled: true, createdAt: '2026-11-14',
  document: { allowedAgentIds: ['agent'], allowedToolActions: { 'echo.record': ['record'] },
    riskByAction: { record: 'medium' }, approvalRequired: { record: true }, maxPayloadBytes: 1048576 },
};
describe('project input payload drafts', () => {
  it('includes actual inputs and thorough unfilled review sections, without inventing results', () => {
    const draft = JSON.parse(buildProjectPayload(project, 'agent', 'echo.record', policy, true));
    expect(draft.project).toMatchObject({ id: 42, name: 'Owner project', clientName: 'Recorded client', recordedPhotoCount: 0, reportedCompletionPercent: 0 });
    expect(draft.task.objective).toBeNull();
    expect(draft.projectInputs.approvedSourceReferences).toEqual([]);
    expect(draft.engineeringReview.calculationStatus).toBe('not_run');
    expect(draft.expectedOutputs.receiptStatus).toBe('not_issued');
    expect(draft.policySnapshot).toMatchObject({ version: 2, digest: 'actual-policy-digest' });
    expect(draft.humanReviewChecklist.length).toBeGreaterThanOrEqual(5);
  });
  it('does not use unavailable detail fields or arbitrary project properties', () => {
    const draft = JSON.parse(buildProjectPayload({ ...project, token: 'must-not-copy' } as typeof project, '', '', null));
    expect(draft.project.clientName).toBeNull();
    expect(draft.project.provenance.detailsSource).toBe('not_available');
    expect(JSON.stringify(draft)).not.toContain('must-not-copy');
    expect(draft.policySnapshot.version).toBeNull();
  });
  it('encodes a real string for hash.sha256 and preserves only the fixed NC2 probe', () => {
    const text = JSON.parse(buildProjectPayload(project, 'agent', 'hash.sha256', policy, true));
    expect(typeof text).toBe('string');
    expect(JSON.parse(text).project.id).toBe(42);
    expect(JSON.parse(buildProjectPayload(project, 'agent', 'nucleus.nc2.roundtrip', policy, true)))
      .toEqual({ sampleId: 'gp-nc2-public-probe-v1' });
  });
  it('uses the actual top-level taskId/resourceId contract only for an unambiguous matching rule', () => {
    const scoped = { ...policy, document: { ...policy.document, taskResourceRules: [
      { agentId: 'agent', toolId: 'echo.record' as const, action: 'record' as const, taskId: 'task-a', resourceIds: ['resource-a'] },
    ] } };
    const draft = JSON.parse(buildProjectPayload(project, 'agent', 'echo.record', scoped));
    expect(draft).toMatchObject({ taskId: 'task-a', resourceId: 'resource-a' });
    const other = JSON.parse(buildProjectPayload(project, 'different-agent', 'echo.record', scoped));
    expect(other.taskId).toBeNull();
    scoped.document.taskResourceRules.push({ ...scoped.document.taskResourceRules[0], taskId: 'task-b' });
    expect(JSON.parse(buildProjectPayload(project, 'agent', 'echo.record', scoped)).taskId).toBeNull();
  });
  it('counts serialized payload bytes rather than editor whitespace', () => {
    expect(payloadByteLength('{\n "value": "é"\n}')).toBe(new TextEncoder().encode('{"value":"é"}').length);
    expect(payloadByteLength('plain text')).toBe(new TextEncoder().encode('"plain text"').length);
  });
});
