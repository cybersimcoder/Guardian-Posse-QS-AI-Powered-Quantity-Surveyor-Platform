import referenceMenus from "./generated/hub-menus.json";
export type JacobModuleId =
  | "ai-governance-evidence" | "autospec" | "forward-plan-engine"
  | "guardian-crm" | "guardianposse-grid" | "kojie-talent-scout"
  | "kojie-tools" | "lsoa-desktop-agent" | "sovereign-wl-composer"
  | "verified-legal-ai";

export interface JacobModule {
  id: JacobModuleId;
  title: string;
  path: string;
  description: string;
}

/** Packaging inventory: all ten modules stay here and keep their routes. */
export const JACOB_MODULES: readonly JacobModule[] = [
  { id: "guardianposse-grid", title: "Grid & governance", path: "/guardianposse-grid", description: "Existing PCM, Nucleus, receipt and secure-communications tools." },
  { id: "kojie-tools", title: "Engineering tools", path: "/kojie-tools", description: "Existing nuclear, cybersecurity, laser and engineering calculations." },
  { id: "forward-plan-engine", title: "Planning", path: "/forward-plan-engine", description: "Projects, activities, forecasting and delivery analysis." },
  { id: "guardian-crm", title: "Business", path: "/guardian-crm", description: "Contacts, clients, opportunities, work orders and meeting history." },
  { id: "kojie-talent-scout", title: "Recruiting", path: "/kojie-talent-scout", description: "Existing recruiting and candidate workflows; ownership remains unchanged." },
  { id: "verified-legal-ai", title: "Legal", path: "/verified-legal-ai", description: "Existing legal analysis, contract and evidence-review tools." },
  { id: "ai-governance-evidence", title: "Compliance evidence", path: "/ai-governance-evidence", description: "Existing governance and CMMC evidence workspaces." },
  { id: "sovereign-wl-composer", title: "Customer workspaces", path: "/sovereign-wl-composer", description: "Workspace setup, governance, communications and installation receipts." },
  { id: "autospec", title: "Automation", path: "/autospec", description: "Existing industrial automation and equipment specifications." },
  { id: "lsoa-desktop-agent", title: "Desktop companion", path: "/lsoa-desktop-agent", description: "Jacob desktop information and existing console surfaces; native authority stays separate." },
];

/** Presentation-only filter. Routes and permissions are untouched. */
export const JACOB_HIDDEN_MODULE_IDS: ReadonlySet<string> = new Set(["guardian-crm", "kojie-talent-scout", "talent-scout", "verified-legal-ai"]);
const HIDDEN_PREFIXES = ["/guardian-crm", "/kojie-talent-scout", "/talent-scout", "/verified-legal-ai"];

/** Canonical path: no query/hash, no trailing slash (except root), lower case. */
export function canonicalHref(href: string): string {
  const base = href.split(/[?#]/)[0].toLowerCase();
  return base.length > 1 ? base.replace(/\/+$/, "") || "/" : base;
}
/** True for CRM, Talent Scout and Legal AI presentation entries. /legal terms and privacy stay visible. */
export function isHiddenHref(href: string): boolean {
  const c = canonicalHref(href);
  return HIDDEN_PREFIXES.some(p => c === p || c.startsWith(p + "/"));
}
/** Modules shown in menus, tool search and browse filters. */
export const JACOB_VISIBLE_MODULES: readonly JacobModule[] = JACOB_MODULES.filter(m => !JACOB_HIDDEN_MODULE_IDS.has(m.id));
/** Filter catalogue routes (e.g. generated routes.json) for presentation. */
export function filterVisibleRoutes<T extends { href: string; module?: string }>(routes: readonly T[]): T[] {
  const seen = new Set<string>();
  return routes.filter(r => {
    if (isHiddenHref(r.href) || (r.module && JACOB_HIDDEN_MODULE_IDS.has(r.module))) return false;
    const c = canonicalHref(r.href);
    if (seen.has(c)) return false;
    seen.add(c); return true;
  });
}

export interface JacobLink { label: string; href: string; description?: string }
export interface JacobArea {
  id: string;
  label: string;
  links: readonly JacobLink[];
}

/** Everyday public tools, available without expanding a domain menu. */
export const JACOB_QUICK_LINKS: readonly JacobLink[] = [
  { label: "Air Monitoring Sandbox", href: "/air-monitoring-sandbox", description: "Nuclear · browser-only sandbox, separate from saved project work and approved site reporting." },
  { label: "Jacob Desktop Download", href: "/lsoa-desktop-agent/", description: "Desktop installation guidance and public bootstrap downloads; signed full-app releases require separate qualification." },
];

/** Short primary flow: start, work, engineer, prove, connect. */
const PRIMARY_AREAS: readonly JacobArea[] = [
  { id: "workspace", label: "Start", links: [
    { label: "Projects", href: "/projects" },
    { label: "Source, Hub & Pi setup", href: "/full-hub-install", description: "GitHub source, operator manual and role-specific installation guidance. Source links do not approve releases or authorize device changes." },
    { label: "Planning", href: "/forward-plan-engine" },
    { label: "Documents & reports", href: "/documents" },
  ] },
  { id: "engineering", label: "Engineering", links: [
    { label: "All engineering tools", href: "/kojie-tools" },
    { label: "Nuclear compliance", href: "/nuclear-compliance" },
    { label: "Radiological surveys", href: "/calc/marssim-software" },
    { label: "License termination", href: "/ltp-builder" },
    { label: "Decommissioning plan", href: "/psdar-builder" },
    { label: "Automation", href: "/autospec" },
  ] },
  { id: "governance", label: "Evidence", links: [
    { label: "Evidence collection", href: "/evidence-collection-center" },
    { label: "CyberDocs upload", href: "/cyber-doc-upload" },
    { label: "Manual evidence upload", href: "/ai-governance-evidence/cmmc-l2#manual-evidence" },
    { label: "Manual POA&M entry", href: "/ai-governance-evidence/nuclear-compliance?tab=pilots" },
    { label: "Compliance evidence", href: "/ai-governance-evidence" },
    { label: "Governance chains", href: "/governance-chains" },
    { label: "Customer workspaces", href: "/sovereign-wl-composer" },
  ] },
  { id: "edge", label: "Hub & comms", links: [
    { label: "Grid & Nucleus", href: "/guardianposse-grid" },
    { label: "Secure communications", href: "/guardianposse-grid/secure-comms" },
    { label: "Hub overview", href: "/sovereign-hub" },
    { label: "Agent Hub", href: "/spiderclaw-agent-hub" },
    { label: "Connections", href: "/connection-fabric" },
    { label: "Settings", href: "/settings" },
  ] },
];

function dedupe(areas: readonly JacobArea[], seen = new Set<string>()): JacobArea[] {
  return areas.map(a => ({ ...a, links: a.links.filter(l => {
    const c = canonicalHref(l.href);
    if (isHiddenHref(l.href) || seen.has(c)) return false;
    seen.add(c); return true;
  }) })).filter(a => a.links.length > 0);
}

/** Active primary navigation. No generated Hub menu merge. */
export const JACOB_AREAS: readonly JacobArea[] = dedupe(PRIMARY_AREAS, new Set(JACOB_QUICK_LINKS.map(l => canonicalHref(l.href))));

const ENGINEERING_MENUS: Record<string, string> = { nuclear: "Nuclear", cybersecurity: "Cybersecurity", laser: "Laser & Photonics" };
/** Retained engineering catalogue (nuclear, cybersecurity, laser), deduplicated against the primary menu. */
export const JACOB_ENGINEERING_CATALOGUE: readonly JacobArea[] = dedupe(
  referenceMenus.filter(m => m.id in ENGINEERING_MENUS).map(m => ({ id: `catalogue-${m.id}`, label: ENGINEERING_MENUS[m.id], links: m.links })),
  new Set([...JACOB_QUICK_LINKS, ...JACOB_AREAS.flatMap(a => a.links)].map(l => canonicalHref(l.href))),
);
