/** Opt-in Guardian Posse nuclear-yellow baseline. See docs/branding-baseline.md. */
export const BRAND_BASELINE = {
  scopeClass: "gp-nuclear-brand",
  lsoaGreen: "#00c8a0",
  nuclearYellow: "#ffd23f",
  ink: "#0b1324",
  navy: "#0f172a",
  minBodyPx: 16,
} as const;

/** Mirrors guardian-qs src/lib/startProjectIntent.ts (query flag survives without sessionStorage). */
export const START_PROJECT_HREF = "/dashboard?start=project";

export type ProjectStep = { n: number; id: string; title: string; body: string; linkLabel: string; href: string };

/** Project-first path. Hrefs are existing routes; callers may resolve them per app. */
export const PROJECT_PATH: readonly ProjectStep[] = [
  { n: 1, id: "intake", title: "Project intake", body: "Create a project or open an existing one. Scope, site and owner are named first.", linkLabel: "Start a project", href: START_PROJECT_HREF },
  { n: 2, id: "requirements", title: "Requirements and approved inputs", body: "Add only data your team has approved for this project. Permissions stay explicit.", linkLabel: "Add approved documents", href: "/cyber-doc-upload" },
  { n: 3, id: "tools", title: "Connected tools", body: "Use the tools linked to the project for analysis and drafting, on this Hub or in the cloud.", linkLabel: "See the tool list", href: "/products" },
  { n: 4, id: "review", title: "Human review and evidence", body: "People check the work. Decisions, receipts and logs are kept for review.", linkLabel: "Open evidence workspace", href: "/ai-governance-evidence/" },
  { n: 5, id: "delivery", title: "Delivery", body: "Your organization decides what is released. To see what a delivered evidence package looks like, try the public demo: it uses generated training records only and is not a production export.", linkLabel: "Try the evidence demo (generated records)", href: "/office-governance-demo" },
];

/** Required scope statement wherever MARSSIM / MARSAME workflows are mentioned. */
export const MARSSIM_SCOPE_NOTE =
  "Software support only. Guardian Posse tools help organize MARSSIM and MARSAME survey data and drafts for your reviewers. They do not approve a site, calibrate instruments, hold release authority or certify results; those remain with your licensed staff and regulator.";
