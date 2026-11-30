/** Only server-backed customer operations belong in this control plane. */
export const CUSTOMER_WORKSPACE_NAV = [
  { href: '/launch', label: 'Workspace onboarding' },
  { href: '/customer-access', label: 'Membership & access' },
  { href: '/brand', label: 'Workspace branding' },
  { href: '/communications', label: 'Secure Comms' },
  { href: '/nucleus-verigate', label: 'Nucleus + VeriGate' },
  { href: '/pi-fleet', label: 'Pi fleet' },
  { href: '/governance', label: 'Governance dashboard' },
  { href: '/setup', label: 'Installation & receipts' },
] as const;

/** Retire descriptive/local-preview pages without breaking bookmarked URLs. */
export const RETIRED_COMPOSER_ROUTES = [
  { path: '/modules', destination: '/launch' },
  { path: '/automations', destination: '/launch' },
  { path: '/security', destination: '/pi-fleet' },
  { path: '/compliance', destination: '/setup' },
] as const;
