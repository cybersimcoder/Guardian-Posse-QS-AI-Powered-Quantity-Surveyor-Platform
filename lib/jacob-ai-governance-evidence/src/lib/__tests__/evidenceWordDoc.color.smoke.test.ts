import { describe, expect, it } from 'vitest';
import { buildCmmcEvidenceDoc } from '../evidenceWordDoc';

describe('CMMC evidence DOCX color handling', () => {
  it('generates a partial-practice document without emitting an 8-digit color', async () => {
    const blob = await buildCmmcEvidenceDoc({
      kind: 'cmmc',
      practice: {
        id: 'AC.L1-3.1.1',
        domain: 'AC',
        domainName: 'Access Control',
        ref: '3.1.1',
        level: 1,
        requirement: 'Limit system access to authorized users.',
        status: 'PARTIAL',
        evidenceMethods: ['Examine'],
        platformEvidence: 'Role-based access control is enforced.',
        gap: 'Account lifecycle policy is not finalized.',
        poamMilestone: 'Finalize the policy within 90 days.',
        customerGuidance: 'Review access logs.',
        sprsWeight: 1,
      },
      mode: 'posture',
    });

    expect(blob.size).toBeGreaterThan(1_000);
    expect(blob.type).toContain('wordprocessingml.document');
  }, 20_000);
});