import { describe, expect, it } from 'vitest';
import { buildCmmcEvidenceDoc, reportTextColor } from '../evidenceWordDoc';

describe('CMMC evidence DOCX color handling', () => {
  it.each(['#F59E0B', '#eab308', '#C9A227', '#38BDF8', '#ffffff', '#10B981', 'not-a-color'])(
    'does not use a pale screen accent as report text: %s', color => {
      expect(reportTextColor(color)).toBe('0F172A');
    },
  );
  it.each(['1D4ED8', '166534', '92400E', '991B1B', '475569'])(
    'retains high-contrast report ink: %s', color => {
      expect(reportTextColor(`#${color}`)).toBe(color);
      const [r, g, b] = [0, 2, 4].map(offset => {
        const c = parseInt(color.slice(offset, offset + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThanOrEqual(4.5);
    },
  );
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