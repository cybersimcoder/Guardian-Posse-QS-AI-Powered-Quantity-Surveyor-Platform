export interface NavItem { label: string; href: string; hint?: string; external?: boolean }

/** Operational workflows. Order is the order of work: collect, review, source, connect. */
export const PRIMARY_NAV: NavItem[] = [
  { label: 'Evidence collection', href: '/evidence-collection-center', hint: 'Collect and review provenance' },
  { label: 'AI Governor', href: '/ai-governor', hint: 'Explicit authority before action' },
  { label: 'Project governance', href: '/project-governance', hint: 'Owner-scoped projects and file checksums' },
  { label: 'Cybersecurity sources', href: '/collect', hint: 'Inbound source feeds' },
  { label: 'Protected connections', href: '/evidence-collection-center?tab=connections', hint: 'Authenticated, sign-in required' },
];

/** Restrained supporting area. Routes remain registered; only menu exposure is reduced. */
export const SUPPORT_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Dashboard', href: '/dashboard' },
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
