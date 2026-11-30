import { describe, it, expect } from 'vitest';
import { EVIDENCE_ROUTES, WORKFLOW_STEPS, READINESS_AREAS, COLLECTION_METHODS, countState, countLabel, classifyHubStatus } from '../evidenceRoutes';
import { allNavItems } from '@/components/navConfig';

const R2_FAMILIES = new Set(['AC','AT','AU','CM','IA','IR','MA','MP','PS','PE','RA','CA','SC','SI']);

describe('evidence route metadata', () => {
  it('defines five ordered workflow steps', () => {
    expect(WORKFLOW_STEPS.map(s => s.id)).toEqual(['scope', 'collect', 'verify', 'review', 'export']);
  });
  it('gives every route purpose, storage, permission and a next action', () => {
    for (const r of EVIDENCE_ROUTES) {
      expect(r.purpose && r.reads && r.storage && r.permission && r.next.href).toBeTruthy();
    }
    expect(EVIDENCE_ROUTES.find(r => r.path === '/evidence/workspace')?.access).toBe('signed-in');
  });
  it('keeps AI Governor in navigation', () => {
    expect(allNavItems().some(i => i.href === '/ai-governor')).toBe(true);
  });
  it('uses only NIST SP 800-171 Rev 2 families', () => {
    for (const a of READINESS_AREAS) for (const f of a.families) expect(R2_FAMILIES.has(f)).toBe(true);
  });
  it('marks unavailable collectors without links', () => {
    for (const m of COLLECTION_METHODS.filter(m => m.support === 'unavailable')) expect(m.href).toBeUndefined();
  });
});

describe('count semantics', () => {
  const base = { signedIn: true, scoped: true, isLoading: false, error: null };
  it('never shows zero before a confirmed scoped result', () => {
    expect(countLabel(countState({ ...base, signedIn: false, value: 0 }))).toBe('Sign in');
    expect(countLabel(countState({ ...base, scoped: false, value: 0 }))).toBe('No scope');
    expect(countLabel(countState({ ...base, isLoading: true, value: 0 }))).toBe('Loading');
    expect(countLabel(countState({ ...base, error: new Error('HTTP 500'), value: 0 }))).toBe('Unavailable');
    expect(countLabel(countState({ ...base, error: new Error('403 forbidden'), value: 0 }))).toBe('No access');
    expect(countLabel(countState({ ...base, value: undefined }))).toBe('Unavailable');
    expect(countLabel(countState({ ...base, value: 0 }))).toBe('0');
  });
  it('classifies hub status failures instead of masking them', () => {
    expect(classifyHubStatus(401).kind).toBe('signed-out');
    expect(classifyHubStatus(403).kind).toBe('denied');
    expect(classifyHubStatus(500).kind).toBe('error');
    expect(classifyHubStatus(200, { a: 1 }).kind).toBe('ok');
  });
});
