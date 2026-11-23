/** Only server-backed customer operations belong in this control plane. */
export const CUSTOMER_WORKSPACE_NAV = [
  { href: '/governance', label: 'Governance dashboard' },
  { href: '/launch', label: 'Customer workspaces' },
  { href: '/communications', label: 'Project communications' },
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
