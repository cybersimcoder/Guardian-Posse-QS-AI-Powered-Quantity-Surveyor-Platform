/**
 * evidenceWordDoc.test.ts
 *
 * Vitest tests for the DOCX helper utilities and the document builders.
 *
 * Tests covering:
 *  1. safeDocxFilename — sanitization, fallback, extension enforcement
 *  2. validateDocxBlob — PK signature, empty blob, minimal size
 *  3. triggerDownload — delayed URL revocation, PK validation errors
 *  4. Individual DOCX outputs from buildCmmcEvidenceDoc,
 *     buildFrameworkEvidenceDoc, buildFrameworkChecklistDoc,
 *     buildCmmcBinderDoc — MIME, PK signature, nontrivial byte count
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';

// jsdom's Blob lacks arrayBuffer; use the browser-compatible Node implementation.
beforeEach(() => { vi.stubGlobal('Blob', NodeBlob); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// ── Helper imports (pure functions, no DOM required) ─────────────────────────
import {
  safeDocxFilename,
  validateDocxBlob,
} from '../evidenceWordDoc';

// ── safeDocxFilename ──────────────────────────────────────────────────────────

describe('safeDocxFilename', () => {
  it('returns fallback for empty string', () => {
    expect(safeDocxFilename('')).toBe('evidence.docx');
  });

  it('returns fallback for whitespace-only string', () => {
    expect(safeDocxFilename('   ')).toBe('evidence.docx');
  });

  it('returns fallback for null-ish values', () => {
    expect(safeDocxFilename(undefined as unknown as string)).toBe('evidence.docx');
    expect(safeDocxFilename(null as unknown as string)).toBe('evidence.docx');
  });

  it('strips path separators', () => {
    const result = safeDocxFilename('../../etc/passwd');
    expect(result).not.toContain('/');
    expect(result).not.toContain('\\');
    expect(result.endsWith('.docx')).toBe(true);
  });

  it('strips null bytes', () => {
    const result = safeDocxFilename('file\x00name');
    expect(result).not.toContain('\x00');
  });

  it('preserves a clean name and ensures .docx extension', () => {
    expect(safeDocxFilename('gp-evidence-AC.L1-3.1.1-2025-01-01')).toBe(
      'gp-evidence-AC.L1-3.1.1-2025-01-01.docx',
    );
  });

  it('does not double-append .docx if already present', () => {
    const result = safeDocxFilename('report.docx');
    expect(result).toBe('report.docx');
    expect(result.endsWith('.docx.docx')).toBe(false);
  });

  it('handles upper-case .DOCX', () => {
    const result = safeDocxFilename('report.DOCX');
    expect(result.endsWith('.DOCX')).toBe(true);
    expect(result.endsWith('.DOCX.docx')).toBe(false);
  });

  it('uses the custom fallback when provided', () => {
    expect(safeDocxFilename('', 'custom-fallback.docx')).toBe('custom-fallback.docx');
  });

  it('strips leading dots and dashes', () => {
    const result = safeDocxFilename('...---filename');
    expect(result.startsWith('.')).toBe(false);
    expect(result.startsWith('-')).toBe(false);
  });

  it('collapses multiple consecutive dashes', () => {
    const result = safeDocxFilename('a---b');
    expect(result).toBe('a-b.docx');
  });
});

// ── validateDocxBlob ──────────────────────────────────────────────────────────

function makeBlob(bytes: number[]): Blob {
  return new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' });
}

const PK_HEADER = [0x50, 0x4B, 0x03, 0x04]; // valid ZIP PK signature

describe('validateDocxBlob', () => {
  it('returns ok:false for null blob', async () => {
    const result = await validateDocxBlob(null as unknown as Blob);
    expect(result.ok).toBe(false);
    expect((result as { ok: false; reason: string }).reason).toMatch(/empty/i);
  });

  it('returns ok:false for 3-byte blob (too small)', async () => {
    const result = await validateDocxBlob(makeBlob([0x50, 0x4B, 0x03]));
    expect(result.ok).toBe(false);
  });

  it('returns ok:false for blob with wrong header', async () => {
    const result = await validateDocxBlob(makeBlob([0x25, 0x50, 0x44, 0x46])); // PDF header
    expect(result.ok).toBe(false);
    expect((result as { ok: false; reason: string }).reason).toMatch(/PK/i);
  });

  it('returns ok:false for a generic PK blob without Word OOXML package parts', async () => {
    const bytes = [...PK_HEADER, ...new Array(100).fill(0x00)];
    const result = await validateDocxBlob(makeBlob(bytes));
    expect(result.ok).toBe(false);
    expect((result as { ok: false; reason: string }).reason).toMatch(/central directory|OOXML/i);
  });

  it('returns ok:false for an all-zero blob', async () => {
    const result = await validateDocxBlob(makeBlob([0x00, 0x00, 0x00, 0x00]));
    expect(result.ok).toBe(false);
  });
});

// ── triggerDownload — delayed revocation and PK validation ────────────────────

describe('triggerDownload', () => {
  async function validDocx() {
    const { buildCmmcEvidenceDoc } = await import('../evidenceWordDoc');
    return buildCmmcEvidenceDoc({
      kind: 'cmmc', mode: 'posture',
      practice: {
        id: 'AC.L1-3.1.1', domain: 'AC', domainName: 'Access Control', ref: '3.1.1', level: 1,
        requirement: 'Synthetic access requirement.', status: 'PARTIAL', evidenceMethods: ['Examine'],
        platformEvidence: 'Synthetic collection record.', customerGuidance: 'Review the evidence.', sprsWeight: 1,
      },
    });
  }
  let revokedUrls: string[];
  let createdUrls: string[];
  let originalCreateObjectURL: typeof URL.createObjectURL;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL;

  beforeEach(() => {
    revokedUrls = [];
    createdUrls = [];
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = (obj: Blob | MediaSource) => {
      const url = `blob:test-${Math.random()}`;
      createdUrls.push(url);
      return url;
    };
    URL.revokeObjectURL = (url: string) => { revokedUrls.push(url); };
    // Mock anchor clicks
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag);
      if (tag === 'a') {
        Object.defineProperty(el, 'click', { value: () => {}, writable: true });
      }
      return el;
    });
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('throws for an invalid blob (wrong signature)', async () => {
    const { triggerDownload } = await import('../evidenceWordDoc');
    const badBlob = makeBlob([0x25, 0x50, 0x44, 0x46, ...new Array(100).fill(0)]);
    await expect(triggerDownload(badBlob, 'test.docx')).rejects.toThrow(/DOCX validation failed/i);
  });

  it('does NOT revoke URL immediately for a valid blob', async () => {
    const { triggerDownload } = await import('../evidenceWordDoc');
    // Build the real OOXML package before faking timers used by the downloader.
    const goodBlob = await validDocx();
    vi.useFakeTimers();
    await triggerDownload(goodBlob, 'test.docx');
    // Should have created URL but NOT yet revoked
    expect(createdUrls.length).toBe(1);
    expect(revokedUrls.length).toBe(0);
    // After 10s delay the revoke should fire
    vi.advanceTimersByTime(10_001);
    expect(revokedUrls.length).toBe(1);
    vi.useRealTimers();
  });

  it('sanitises filename via safeDocxFilename', async () => {
    const { triggerDownload } = await import('../evidenceWordDoc');
    const goodBlob = await validDocx();
    const createElement = vi.mocked(document.createElement);
    vi.useFakeTimers();
    await triggerDownload(goodBlob, '../../bad/path.docx');
    const anchor = createElement.mock.results.map(result => result.value)
      .find(element => element instanceof HTMLAnchorElement) as HTMLAnchorElement;
    expect(anchor).toBeDefined();
    expect(anchor.download).not.toContain('/');
    expect(anchor.download.endsWith('.docx')).toBe(true);
    vi.useRealTimers();
  });
});

// ── DOCX builders — PK signature, MIME, nontrivial bytes ─────────────────────

// Only run the builder tests if docx is resolvable (they are integration-style).
// Use dynamic import to avoid top-level import errors in constrained environments.

describe('buildCmmcEvidenceDoc — DOCX output', () => {
  it('produces a non-empty blob with PK signature (no collected evidence)', async () => {
    const { buildCmmcEvidenceDoc } = await import('../evidenceWordDoc');
    const blob = await buildCmmcEvidenceDoc({
      kind: 'cmmc',
      practice: {
        id: 'AC.L1-3.1.1',
        domain: 'AC',
        domainName: 'Access Control',
        ref: '3.1.1',
        level: 1,
        requirement: 'Limit system access to authorized users.',
        status: 'MET',
        evidenceMethods: ['Examine'],
        platformEvidence: 'Role-based access control is enforced.',
        evidenceArtifact: 'GP-AC-001',
        customerGuidance: 'Review access logs.',
        sprsWeight: 1,
      },
      mode: 'posture',
    });
    expect(blob.size).toBeGreaterThan(1000);
    const validation = await validateDocxBlob(blob);
    expect(validation.ok).toBe(true);
  });

  it('produces a larger blob when collected evidence items are provided', async () => {
    const { buildCmmcEvidenceDoc } = await import('../evidenceWordDoc');
    const withoutEvidence = await buildCmmcEvidenceDoc({
      kind: 'cmmc',
      practice: {
        id: 'AC.L1-3.1.1',
        domain: 'AC',
        domainName: 'Access Control',
        ref: '3.1.1',
        level: 1,
        requirement: 'Limit system access to authorized users.',
        status: 'MET',
        evidenceMethods: ['Examine'],
        platformEvidence: 'Role-based access control is enforced.',
        evidenceArtifact: 'GP-AC-001',
        customerGuidance: 'Review access logs.',
        sprsWeight: 1,
      },
      mode: 'posture',
    });
    const withEvidence = await buildCmmcEvidenceDoc({
      kind: 'cmmc',
      practice: {
        id: 'AC.L1-3.1.1',
        domain: 'AC',
        domainName: 'Access Control',
        ref: '3.1.1',
        level: 1,
        requirement: 'Limit system access to authorized users.',
        status: 'MET',
        evidenceMethods: ['Examine'],
        platformEvidence: 'Role-based access control is enforced.',
        evidenceArtifact: 'GP-AC-001',
        customerGuidance: 'Review access logs.',
        sprsWeight: 1,
      },
      mode: 'posture',
      collectedEvidence: [
        {
          filename: 'access-policy.pdf',
          sourceType: 'upload',
          sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
          collectedAt: '2025-01-15T10:00:00Z',
          description: 'Reviewed access control policy',
          state: 'accepted',
        },
        {
          filename: 'rbac-screenshot.png',
          sourceType: 'scan',
          sha256: 'fedcba6543210987fedcba6543210987fedcba6543210987fedcba6543210987',
          collectedAt: '2025-01-16T12:00:00Z',
          description: null,
          state: 'suggested',
        },
      ],
    });
    // Document with collected evidence must be larger
    expect(withEvidence.size).toBeGreaterThan(withoutEvidence.size);
    const validation = await validateDocxBlob(withEvidence);
    expect(validation.ok).toBe(true);
  });
});

describe('buildFrameworkEvidenceDoc — DOCX output', () => {
  it('produces a non-empty blob with PK signature', async () => {
    const { buildFrameworkEvidenceDoc } = await import('../evidenceWordDoc');
    const blob = await buildFrameworkEvidenceDoc({
      kind: 'framework',
      framework: {
        id: 'fedramp',
        name: 'FedRAMP',
        version: 'Rev 5',
        badgeLabel: 'FedRAMP',
      },
      family: { abbrev: 'AC', name: 'Access Control' },
      control: {
        id: 'AC-2',
        title: 'Account Management',
        status: 'MET',
        mechanism: 'Automated account provisioning and deprovisioning.',
        gpReceipt: 'FCGR-AC2-CR',
        artifact: 'account-management-evidence',
      },
    });
    expect(blob.size).toBeGreaterThan(1000);
    const validation = await validateDocxBlob(blob);
    expect(validation.ok).toBe(true);
  });
});

describe('buildFrameworkChecklistDoc — DOCX output', () => {
  it('produces a non-empty blob with PK signature', async () => {
    const { buildFrameworkChecklistDoc } = await import('../evidenceWordDoc');
    const blob = await buildFrameworkChecklistDoc({
      id: 'soc2',
      name: 'SOC 2',
      version: 'AICPA 2017',
      badgeLabel: 'SOC 2',
      accentColor: '#6366F1',
      families: [
        {
          abbrev: 'CC',
          name: 'Common Criteria',
          controls: [
            {
              id: 'CC1.1',
              title: 'Control Environment',
              status: 'MET',
              mechanism: 'Board oversight and ethics policies.',
              gpReceipt: 'CCGR-CC11-CR',
              artifact: 'board-minutes',
            },
          ],
        },
      ],
    });
    expect(blob.size).toBeGreaterThan(1000);
    const validation = await validateDocxBlob(blob);
    expect(validation.ok).toBe(true);
  });
});

describe('buildCmmcBinderDoc — DOCX output', () => {
  const basePractice = {
    id: 'AC.L1-3.1.1',
    domain: 'AC',
    domainName: 'Access Control',
    ref: '3.1.1',
    level: 1 as const,
    requirement: 'Limit system access to authorized users.',
    status: 'MET' as const,
    evidenceMethods: ['Examine'] as Array<'Examine' | 'Interview' | 'Test'>,
    platformEvidence: 'RBAC enforced.',
    evidenceArtifact: 'GP-AC-001',
    customerGuidance: 'Review access logs.',
    sprsWeight: 1,
  };

  it('produces a non-empty blob with PK signature', async () => {
    const { buildCmmcBinderDoc } = await import('../evidenceWordDoc');
    const blob = await buildCmmcBinderDoc([basePractice], 'posture', 'ALL');
    expect(blob.size).toBeGreaterThan(1000);
    const validation = await validateDocxBlob(blob);
    expect(validation.ok).toBe(true);
  });

  it('binder with collected evidence is larger than without (Evidence Artifact Register)', async () => {
    const { buildCmmcBinderDoc } = await import('../evidenceWordDoc');
    const withoutEvidence = await buildCmmcBinderDoc([basePractice], 'posture', 'ALL');
    const withEvidence = await buildCmmcBinderDoc(
      [{
        ...basePractice,
        collectedEvidence: [
          {
            filename: 'access-policy.pdf',
            sourceType: 'upload',
            sha256: 'abc1234567890000abc1234567890000abc1234567890000abc1234567890000',
            collectedAt: '2025-01-15T10:00:00Z',
            description: 'Policy doc',
            state: 'accepted' as const,
          },
        ],
      }],
      'posture',
      'ALL',
    );
    expect(withEvidence.size).toBeGreaterThan(withoutEvidence.size);
    const validation = await validateDocxBlob(withEvidence);
    expect(validation.ok).toBe(true);
  });
});
