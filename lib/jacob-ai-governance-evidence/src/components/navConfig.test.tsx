import { describe, it, expect } from 'vitest';
import { PRIMARY_NAV, SUPPORT_NAV, allNavItems, FORBIDDEN_NAV_PATTERNS, isActivePath, isPrimaryActive } from './navConfig';

describe('navigation config', () => {
  it('keeps the primary menu to four governance workflows', () => {
    expect(PRIMARY_NAV.map(i => i.href)).toEqual([
      '/dashboard', '/cmmc-l2', '/fedramp', '/jacob',
    ]);
  });
  it('has no demo, simulation, lab or patent entrypoints', () => {
    for (const item of allNavItems()) {
      for (const p of FORBIDDEN_NAV_PATTERNS) {
        expect(`${item.label} ${item.href}`).not.toMatch(p);
      }
    }
  });
  it('removes commercial and duplicate source navigation without removing Governor', () => {
    expect(allNavItems().some(i => ['/products', '/collect', '/packs', '/about', '/hipaa', '/soc2'].includes(i.href))).toBe(false);
    expect(allNavItems().find(i => i.href === '/ai-governor')?.label).toBe('AI Governor');
  });
  it('has unique labels and few support groups', () => {
    const labels = allNavItems().map(i => i.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(SUPPORT_NAV.length).toBeLessThanOrEqual(3);
  });
  it('matches active paths ignoring query', () => {
    expect(isActivePath('/ai-governor', '/ai-governor')).toBe(true);
    expect(isActivePath('/evidence-collection-center', '/evidence-collection-center?tab=connections')).toBe(true);
    expect(isActivePath('/', '/ai-governor')).toBe(false);
  });
  it.each([
    ['', 'Collection & documents'],
    ['?tab=collection', 'Collection & documents'],
    ['?tab=custody', 'Collection & documents'],
    ['?tab=governance', 'Review & verify'],
    ['?tab=connections', 'Protected connections'],
    ['?tab=connections-other', 'Collection & documents'],
  ])('retains distinct collection destinations for search %s', (search, expected) => {
    const active = SUPPORT_NAV.flatMap(group => group.items).filter(item => isPrimaryActive('/evidence-collection-center', search, item.href));
    expect(active.map(item => item.label)).toEqual([expected]);
  });
});
