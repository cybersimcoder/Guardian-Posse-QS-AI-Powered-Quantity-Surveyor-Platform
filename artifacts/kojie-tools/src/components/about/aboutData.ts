// Public descriptions drawn from the supplied service plan; financial data
// stays private. An engagement description is not a credential assertion.
export interface Service {
  code: string;
  title: string;
  summary: string;
  includes: string[];
  boundary: string;
}

export const SERVICES: Service[] = [
  {
    code: "01",
    title: "CMMC readiness consulting · CCP scope",
    summary: "Readiness advisory for organizations working toward CMMC: scoping, gap review, control interpretation and the documentation trail an assessment will ask for.",
    includes: ["Scoping and asset categorization", "Gap analysis against practice objectives", "Evidence inventory and SSP preparation support"],
    boundary: "Advisory and preparation only. Credential-dependent work is confirmed before engagement.",
  },
  {
    code: "02",
    title: "CCA-aligned consulting and pre-assessment",
    summary: "Mock-assessment style walkthroughs that test whether evidence, interviews and artifacts hold together before a formal assessment is scheduled.",
    includes: ["Evidence sufficiency review", "Interview and walkthrough rehearsal", "Findings prioritized by remediation effort"],
    boundary: "Not a C3PAO assessment and no certification outcome is promised.",
  },
  {
    code: "03",
    title: "CMMC and NIST 800-series support",
    summary: "Practical help mapping NIST SP 800-171 and related 800-series guidance to how your teams actually work, so policy and practice say the same thing.",
    includes: ["Control-to-procedure mapping", "Policy and procedure drafting", "Ongoing readiness check-ins"],
    boundary: "Supports your compliance program; decisions remain with your organization.",
  },
  {
    code: "04",
    title: "FedRAMP readiness",
    summary: "Preparation support for cloud offerings pursuing FedRAMP: boundary definition, control narratives and package organization.",
    includes: ["Authorization boundary drafting", "Control implementation narratives", "Package structure and review"],
    boundary: "Preparation only. No ATO or authorization outcome is guaranteed.",
  },
  {
    code: "05",
    title: "Multidisciplinary penetration testing",
    summary: "Scoped testing across network, application and configuration surfaces, written up so engineers can act on it and reviewers can follow it.",
    includes: ["Rules of engagement and scope agreement", "Findings with reproduction notes", "Remediation retest planning"],
    boundary: "Performed only under written authorization; tester qualifications confirmed per engagement.",
  },
  {
    code: "06",
    title: "Managed cloud planning",
    summary: "Plan hosting, access, backups and change records for a defined workload before deciding how to deploy it.",
    includes: ["Environment planning and hardening", "Patch and change records", "Backup and recovery planning"],
    boundary: "Planning only on this site. Do not submit CUI. Hosting alone does not establish CMMC compliance or FedRAMP authorization.",
  },
  {
    code: "07",
    title: "Compliance software",
    summary: "Tools that keep controls, evidence and review notes organized and traceable instead of scattered across inboxes and shared drives.",
    includes: ["Evidence package assembly", "Audit trail and supported integrity-verification views", "Regulation reference library"],
    boundary: "Software supports review; it does not replace an assessor or regulator.",
  },
  {
    code: "08",
    title: "Custom application development",
    summary: "Purpose-built applications for technical teams, including engineering calculators that show their inputs, method and references.",
    includes: ["Engineering calculators with shown work", "Workflow and data-entry applications", "Integration with existing tools"],
    boundary: "We build software. We do not provide project-controls consulting.",
  },
  {
    code: "09",
    title: "AI-native and offline solutions",
    summary: "AI-assisted tools designed with human review in the loop, including options that can run without internet connectivity.",
    includes: ["Human-review checkpoints", "On-Premises deployment", "Air-Gapped options where the installed package supports it"],
    boundary: "Scoped after provisioning; capability depends on the installed package and hardware.",
  },
];

export interface Person {
  id: string;
  name: string;
  initials: string;
  title: string;
  focus: string;
  bio: string;
  basis: "Resume" | "Self-reported";
}

// Curated from the existing public Grid roster (src/data/team.ts).
// Keep identity and provenance in sync; do not copy clearance or private details.
export const TEAM: Person[] = [
  {
    id: "james-collins",
    name: "James (Kojie) Collins",
    initials: "JC",
    title: "Founder & Managing Partner",
    focus: "AI Platform Architect and AI Automation Lead",
    bio: "Architect of the Guardian Posse platform. Brings software configuration management discipline from 13 years at Lockheed Martin RMS to how tools are built, released and traced.",
    basis: "Self-reported",
  },
  {
    id: "travis-taylor",
    name: "Travis A. Taylor",
    initials: "TT",
    title: "CEO & Managing Partner",
    focus: "Cybersecurity, RMF and secure operations",
    bio: "Security leader with an 18-year management career and 20 years of military service across risk management, accreditation work and security operations.",
    basis: "Resume",
  },
  {
    id: "jeremy-millen",
    name: "Jeremy Millen",
    initials: "JM",
    title: "President & Managing Partner",
    focus: "Infrastructure design and business development",
    bio: "Focuses on infrastructure design and business development, with background experience in electronic warfare.",
    basis: "Self-reported",
  },
  {
    id: "greg-hyatt",
    name: "Greg Hyatt",
    initials: "GH",
    title: "COO & Managing Partner",
    focus: "Web and application delivery",
    bio: "More than 20 years in web design and application development: hosting architecture, semantic design and moving products from idea to launch.",
    basis: "Resume",
  },
];

export type DestKind = "kojie" | "qs" | "doc";
export interface Destination {
  label: string;
  path: string;
  kind: DestKind;
  why: string;
  note?: string;
}

export const DESTINATIONS: { group: string; intro: string; items: Destination[] }[] = [
  {
    group: "Start a project",
    intro: "Guardian QS is where project work begins.",
    items: [
      { label: "QS Dashboard", path: "/dashboard", kind: "qs", why: "Start or select a project and keep its inputs in one place.", note: "Sign-in may be required" },
      { label: "Evidence Packages", path: "/evidence-packages", kind: "qs", why: "Assemble the records a reviewer needs to follow your reasoning." },
      { label: "Sovereign Hub", path: "/sovereign-hub", kind: "qs", why: "Review reported operations, package status and available evidence for your installation." },
      { label: "Products", path: "/products", kind: "qs", why: "See the full Guardian Posse product catalogue in one view." },
    ],
  },
  {
    group: "Work the numbers",
    intro: "Kojie Tools holds the references and calculators.",
    items: [
      { label: "Kojie Tools home", path: "/", kind: "kojie", why: "Browse calculators by discipline." },
      { label: "Regulations Library", path: "/regulations-library", kind: "kojie", why: "Look up the regulatory references behind a calculation." },
      { label: "Math Verification", path: "/math-verification", kind: "kojie", why: "See how calculator math is checked and where its limits are." },
      { label: "Audit Trail", path: "/audit-trail", kind: "kojie", why: "Understand how actions and results are recorded for later review." },
    ],
  },
  {
    group: "Meet and reach us",
    intro: "Grid and Composer are separate apps on this platform.",
    items: [
      { label: "Guardian Posse Grid", path: "/guardianposse-grid/", kind: "doc", why: "The company and operations hub." },
      { label: "Full team", path: "/guardianposse-grid/team", kind: "doc", why: "Capability details for each partner, with the basis of each profile." },
      { label: "Contact", path: "/guardianposse-grid/contact", kind: "doc", why: "Start a conversation about scope before any engagement." },
      { label: "Sovereign WL Composer", path: "/sovereign-wl-composer/launch", kind: "doc", why: "Compose a white-label deployment configuration." },
    ],
  },
];
