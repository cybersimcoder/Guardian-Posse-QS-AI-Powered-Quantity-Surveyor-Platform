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

/** One application, with the existing domain implementations as modules. */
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

export interface JacobArea {
  id: string;
  label: string;
  links: readonly { label: string; href: string; description?: string }[];
}

/** Derived from the Guardian Hub's existing domains, not new capabilities. */
const PRIMARY_AREAS: readonly JacobArea[] = [
  { id: "workspace", label: "Workspace", links: [
    { label: "Start with Jacob", href: "/jacob" },
    { label: "Find a tool", href: "/jacob/tools" },
    { label: "Projects", href: "/projects" },
    { label: "Connections", href: "/connection-fabric" },
    { label: "Documents & reports", href: "/documents" },
    { label: "Planning", href: "/forward-plan-engine" },
    { label: "Business", href: "/guardian-crm" },
    { label: "Recruiting", href: "/kojie-talent-scout" },
  ] },
  { id: "nuclear", label: "Nuclear", links: [
    { label: "Nuclear compliance", href: "/nuclear-compliance" },
    { label: "Calculators", href: "/kojie-tools" },
    { label: "License termination", href: "/ltp-builder" },
    { label: "Decommissioning plan", href: "/psdar-builder" },
    { label: "Radiological surveys", href: "/calc/marssim-software" },
  ] },
  { id: "engineering", label: "Engineering", links: [
    { label: "All engineering tools", href: "/kojie-tools" },
    { label: "Automation", href: "/autospec" },
  ] },
  { id: "edge", label: "Hub & edge", links: [
    { label: "Hub overview", href: "/sovereign-hub" },
    { label: "Pi fleet", href: "/pi-telemetry" },
    { label: "Grid & Nucleus", href: "/guardianposse-grid" },
    { label: "Desktop companion", href: "/lsoa-desktop-agent" },
    { label: "Hub logs", href: "/log-agg?view=native" },
  ] },
  { id: "communications", label: "Communications", links: [
    { label: "Secure communications", href: "/guardianposse-grid/secure-comms" },
    { label: "Meeting rooms", href: "/guardianposse-grid/secure-meet" },
    { label: "Messages", href: "/guardianposse-grid/pq-messenger" },
  ] },
  { id: "governance", label: "Governance", links: [
    { label: "Governance chains", href: "/governance-chains" },
    { label: "Evidence collection", href: "/evidence-collection-center" },
    { label: "Compliance evidence", href: "/ai-governance-evidence" },
    { label: "Customer workspaces", href: "/sovereign-wl-composer" },
    { label: "Legal tools", href: "/verified-legal-ai" },
    { label: "Settings", href: "/settings" },
  ] },
];

const referenceArea: Record<string, string> = {
  nuclear: "nuclear", deploy: "edge", "secure-comms": "communications",
  ecosystem: "workspace", sovereignty: "governance", command: "governance",
};
/** Retain the actual Hub's complete static menu, including its two tool domains. */
export const JACOB_AREAS: readonly JacobArea[] = (() => {
  const result = PRIMARY_AREAS.map(area => ({ ...area, links: [...area.links] }));
  for (const menu of referenceMenus) {
    const id = referenceArea[menu.id] ?? menu.id;
    let area = result.find(candidate => candidate.id === id);
    if (!area) { area = { id, label: menu.label, links: [] }; result.push(area); }
    for (const link of menu.links) if (!area.links.some(existing => existing.href === link.href)) area.links.push(link);
  }
  return result;
})();
