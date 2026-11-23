export interface NavItem { label: string; href: string; hint?: string; external?: boolean }

/** Operational workflows: choose scope, collect, review, inspect sources, connect. */
export const PRIMARY_NAV: NavItem[] = [
  { label: 'Projects', href: '/dashboard', hint: 'Select an authorized project and pilot' },
  { label: 'Collect evidence', href: '/evidence-collection-center', hint: 'Open intake and saved documents' },
  { label: 'Review & verify', href: '/evidence-collection-center?tab=governance', hint: 'Find qualification and source review tools' },
  { label: 'Sources', href: '/collect', hint: 'Inspect scoped cybersecurity evidence' },
  { label: 'Connections', href: '/evidence-collection-center?tab=connections', hint: 'Protected; sign-in required' },
];

/** Restrained supporting area. Routes remain registered; only menu exposure is reduced. */
export const SUPPORT_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Evidence workspace', href: '/evidence/workspace' },
      { label: 'How evidence works', href: '/evidence' },
      { label: 'Platform readiness', href: '/platform-readiness' },
      { label: 'Project governance', href: '/project-governance' },
      { label: 'AI Governor', href: '/ai-governor' },
      { label: 'Nuclear compliance', href: '/nuclear-compliance' },
      { label: 'Evidence packages', href: '/packages' },
      { label: 'Relay packs', href: '/packs' },
      { label: 'About', href: '/about' },
    ],
  },
  {
    title: 'Frameworks',
    items: [
      { label: 'Framework operations', href: '/framework-operations' },
      { label: 'CMMC L2 workspace', href: '/cmmc-l2' },
      { label: 'NIST SP 800-171', href: '/nist-800-171' },
      { label: 'FedRAMP Moderate', href: '/fedramp' },
      { label: 'HIPAA Security Rule', href: '/hipaa' },
      { label: 'NERC CIP', href: '/nerc-cip' },
      { label: 'NIST AI RMF', href: '/nist-ai-rmf' },
      { label: 'PCI DSS 4.0', href: '/pci-dss' },
      { label: 'ISO/IEC 27001', href: '/iso-27001' },
      { label: 'SOC 2 Type II', href: '/soc2' },
      { label: 'CMMC control registry', href: '/registry' },
    ],
  },
  {
    title: 'Catalogue',
    items: [{ label: 'Products catalogue', href: '/products', external: true }],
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
