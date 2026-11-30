export interface NavItem { label: string; href: string; hint?: string; external?: boolean }

/** Four simple destinations; detailed tools remain in the supporting Reference menu. */
export const PRIMARY_NAV: NavItem[] = [
  { label: 'Workspace', href: '/dashboard', hint: 'Select an authorized project and pilot' },
  { label: 'CMMC', href: '/cmmc-l2', hint: 'CMMC evidence collection' },
  { label: 'FedRAMP', href: '/fedramp', hint: 'Retained framework references' },
  { label: 'Ask Jacob', href: '/jacob', hint: 'Public source-based evidence guidance' },
];

/** Restrained supporting area. Routes remain registered; only menu exposure is reduced. */
export const SUPPORT_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Evidence workspace', href: '/evidence/workspace' },
      { label: 'How evidence works', href: '/evidence' },
      { label: 'Collection & documents', href: '/evidence-collection-center' },
      { label: 'Review & verify', href: '/evidence-collection-center?tab=governance' },
      { label: 'Protected connections', href: '/evidence-collection-center?tab=connections' },
      { label: 'Platform readiness', href: '/platform-readiness' },
      { label: 'Project governance', href: '/project-governance' },
      { label: 'AI Governor', href: '/ai-governor' },
      { label: 'Nuclear compliance', href: '/nuclear-compliance' },
      { label: 'Evidence packages', href: '/packages' },
    ],
  },
  {
    title: 'Frameworks',
    items: [
      { label: 'Framework operations', href: '/framework-operations' },
      { label: 'CMMC L2 workspace', href: '/cmmc-l2' },
      { label: 'NIST SP 800-171', href: '/nist-800-171' },
      { label: 'CMMC control registry', href: '/registry' },
    ],
  },
];

export const FORBIDDEN_NAV_PATTERNS = [/simulat/i, /demo/i, /\blab\b/i, /patent/i, /buying-triggers/, /geospatial/, /hak5/];

export function allNavItems(): NavItem[] {
  return [...PRIMARY_NAV, ...SUPPORT_NAV.flatMap(s => s.items)];
}

export function isActivePath(location: string, href: string): boolean {
  const path = href.split('?')[0];
  return path === '/' ? location === '/' : location === path || location.startsWith(path + '/');
}

export function isPrimaryActive(location: string, search: string, href: string): boolean {
  if (!isActivePath(location, href)) return false;
  const [path, query] = href.split('?');
  if (path !== '/evidence-collection-center') return true;

  const currentTab = new URLSearchParams(search).get('tab');
  const linkedTab = new URLSearchParams(query).get('tab');
  if (linkedTab) return currentTab === linkedTab;
  // Custody belongs to the collection workspace but has no top-level link.
  return currentTab !== 'governance' && currentTab !== 'connections';
}
