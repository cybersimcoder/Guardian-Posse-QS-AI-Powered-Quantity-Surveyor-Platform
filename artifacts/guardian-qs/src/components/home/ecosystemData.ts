// Homepage ecosystem directory: every visible destination with a plain-language
// purpose and an honest description of what opens. The canonical portfolio
// authority remains /products; this list is navigation, not a catalogue.

export type DestinationKind = "demo" | "workspace" | "overview" | "setup";

export interface Destination {
  label: string;
  href: string;
  /** Explicit testid; otherwise derived from href to preserve existing ids. */
  testId?: string;
  kind: DestinationKind;
  purpose: string;
  opens: string;
  signIn?: boolean;
}

export interface DestinationGroup {
  id: string;
  title: string;
  lede: string;
  items: Destination[];
}

export const KIND_META: Record<DestinationKind, { label: string; hint: string; className: string }> = {
  demo: {
    label: "Demo",
    hint: "Fixed reference data you can inspect",
    className: "text-[#FFB800] border-[#FFB800]/40 bg-[#FFB800]/10",
  },
  workspace: {
    label: "Workspace",
    hint: "Working application; account or license may apply",
    className: "text-primary border-primary/40 bg-primary/10",
  },
  overview: {
    label: "Product overview",
    hint: "Describes the offering and its stated boundaries",
    className: "text-sky-300 border-sky-300/40 bg-sky-300/10",
  },
  setup: {
    label: "Setup",
    hint: "Installation or provisioning instructions",
    className: "text-emerald-300 border-emerald-300/40 bg-emerald-300/10",
  },
};

export function destinationTestId(d: Destination): string {
  return d.testId ?? `link-tool-${d.href.replace(/\W+/g, "-")}`;
}

export const DESTINATION_GROUPS: DestinationGroup[] = [
  {
    id: "nuclear",
    title: "Nuclear and radiological work",
    lede: "Where the survey-to-evidence proof point lives, plus the calculators behind it.",
    items: [
      {
        label: "Guardian QS platform",
        href: "/dashboard",
        kind: "workspace",
        signIn: true,
        purpose: "Project workspace for decommissioning surveys, calculations and evidence packages.",
        opens: "The Guardian QS dashboard. You will be asked to sign in first.",
      },
      {
        label: "MARSSIM",
        href: "/kojie-tools/marssim-software",
        kind: "overview",
        purpose: "Survey design and statistical tests aligned to the MARSSIM method.",
        opens: "The MARSSIM software page inside Kojie Tools.",
      },
      {
        label: "Calculator bundle",
        href: "/kojie-tools/",
        kind: "workspace",
        purpose: "Licensed engineering calculators with visible formulas. A paid license applies.",
        opens: "The Kojie Tools calculator index.",
      },
    ],
  },
  {
    id: "governance",
    title: "AI governance and security evidence",
    lede: "Tools that check, record and package what happened so a person can review it.",
    items: [
      {
        label: "Cybersecurity Document Audit",
        href: "/cyber-doc-upload",
        kind: "workspace",
        purpose: "Upload policy or security documents for an AI-assisted review you then check.",
        opens: "The document upload and review workspace.",
      },
      {
        label: "VeriGate",
        href: "/guardianposse-grid/verigate",
        testId: "hub-product-guardian-posse-verigate",
        kind: "overview",
        purpose: "Evaluation kit that checks synthetic payloads and returns verified, caveated or rejected.",
        opens: "The VeriGate product page in Guardian Posse Grid, with its stated limits.",
      },
      {
        label: "SpiderClaw Standalone",
        href: "/guardianposse-grid/spiderclaw-standalone",
        kind: "overview",
        purpose: "Linux service that collects evidence signals on infrastructure you own.",
        opens: "The product page and installer download details.",
      },
      {
        label: "Pen Testing Pi",
        href: "/guardianposse-grid/pen-testing-pi",
        kind: "overview",
        purpose: "Dedicated appliance for authorized, scope-bound security testing.",
        opens: "The hardware product page with pricing and enrollment steps.",
      },
    ],
  },
  {
    id: "infrastructure",
    title: "Run it on your own hardware",
    lede: "Setup pages. Following them prepares a device; it does not certify one.",
    items: [
      {
        label: "Full Hub installation",
        href: "/full-hub-install",
        kind: "setup",
        purpose: "Step-by-step instructions to install the Hub on a machine you control.",
        opens: "The installation walkthrough with verification and recovery steps.",
      },
      {
        label: "Guardian Posse Grid (Operator Workspace)",
        href: "/guardianposse-grid/",
        kind: "workspace",
        purpose: "Operator workspace for Pi enrollment, signed Nucleus telemetry, and receipt verification.",
        opens: "Guardian Posse Grid home.",
      },
      {
        label: "Add a Pi",
        href: "/guardianposse-grid/pi-fleet",
        kind: "setup",
        signIn: true,
        purpose: "Open fleet setup to enroll a Raspberry Pi and review node status.",
        opens: "The Pi fleet page in Guardian Posse Grid. Sign-in is required.",
      },
      {
        label: "Nucleus Telemetry",
        href: "/guardianposse-grid/nucleus-telemetry",
        kind: "workspace",
        purpose: "Inspect signed Nucleus codec heartbeats, compression receipts, and chain heads.",
        opens: "The Nucleus telemetry view in Guardian Posse Grid.",
      },
      {
        label: "Edge Control Center",
        href: "/sovereign-hub",
        kind: "workspace",
        signIn: true,
        purpose: "Operator view of connected Hub and Pi devices you have enrolled.",
        opens: "The Hub control center. Sign-in is required.",
      },
      {
        label: "Desktop Agent",
        href: "/lsoa-desktop-agent/",
        kind: "overview",
        purpose: "Desktop assistant designed for local model workflows.",
        opens: "The public product page for the Desktop Agent.",
      },
    ],
  },
  {
    id: "business",
    title: "Business and people",
    lede: "Purpose-built applications for the teams around regulated work.",
    items: [
      {
        label: "Guardian CRM",
        href: "/guardian-crm/",
        kind: "workspace",
        purpose: "Track opportunities and contacts with time-stamped interaction history.",
        opens: "The Guardian CRM application.",
      },
      {
        label: "Talent Scout",
        href: "/talent-scout/",
        kind: "workspace",
        purpose: "Find and review candidates for technical and regulated roles.",
        opens: "The Kojie Talent Scout application.",
      },
      {
        label: "Verified Legal AI",
        href: "/verified-legal-ai/",
        kind: "workspace",
        purpose: "Legal research assistance where cited sources stay visible for review.",
        opens: "The Verified Legal AI application.",
      },
      {
        label: "Forward Plan Engine",
        href: "/forward-plan-engine/",
        kind: "workspace",
        purpose: "Schedule analysis software for teams that run their own project controls.",
        opens: "The Forward Plan Engine application.",
      },
    ],
  },
];
