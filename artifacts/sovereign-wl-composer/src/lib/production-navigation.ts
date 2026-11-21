/** Only server-backed customer operations belong in this control plane. */
export const CUSTOMER_WORKSPACE_NAV = [
  { href: '/governance', label: 'Governance dashboard' },
  { href: '/launch', label: 'Customer workspaces' },
  { href: '/customer-access', label: 'Membership & access' },
  { href: '/brand', label: 'Saved customer logos' },
  { href: '/pi-fleet', label: 'Governed Pi operations' },
  { href: '/setup', label: 'Installation & receipts' },
] as const;

/** Retire descriptive/local-preview pages without breaking bookmarked URLs. */
export const RETIRED_COMPOSER_ROUTES = [
  { path: '/modules', destination: '/launch' },
  { path: '/automations', destination: '/launch' },
  { path: '/security', destination: '/pi-fleet' },
  { path: '/compliance', destination: '/setup' },
] as const;

/** The private owner pilot package serves only these routes; other links would 404. */
export const PILOT_ROUTES: readonly string[] = ['/governance', '/launch'];
export const isOwnerPilot = (mode: unknown = import.meta.env?.VITE_GP_PILOT_MODE) => mode === 'owner';
export const workspaceNav = (pilot = isOwnerPilot()) =>
  pilot ? CUSTOMER_WORKSPACE_NAV.filter(item => PILOT_ROUTES.includes(item.href)) : CUSTOMER_WORKSPACE_NAV;
