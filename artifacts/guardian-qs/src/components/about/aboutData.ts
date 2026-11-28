export interface EcoProduct {
  id: string;
  name: string;
  kind: string;
  description: string;
  path: string;
  action: string;
  note?: string;
}

export const PRODUCTS: EcoProduct[] = [
  { id: "guardian-qs", name: "Guardian QS", kind: "Projects and evidence", description: "Start or open a project, keep survey and project inputs together, and assemble evidence packages for review.", path: "/dashboard", action: "Open the dashboard", note: "Sign-in may be required" },
  { id: "nucleus", name: "Nucleus", kind: "Lossless compression", description: "Reduce the amount of data you move or store without changing the original bytes. Compare results on your own workload before making savings estimates.", path: "/nucleus", action: "Explore Nucleus" },
  { id: "verigate", name: "VeriGate", kind: "Signed evidence checks", description: "Check that signed evidence and receipts are intact and come from where they say. It confirms the record, not whether the analysis inside it is correct.", path: "/verigate-sovereign-bridge", action: "Open VeriGate" },
  { id: "kojie-tools", name: "Kojie Tools", kind: "Engineering calculators", description: "Calculators and reference material for radiological, electrical and process work. Each tool shows its inputs and method.", path: "/kojie-tools/", action: "Browse the calculators" },
  { id: "grid", name: "Guardian Posse Grid", kind: "Governance and operations", description: "Explore governance workflows and operational views, meet the full team and find the right point of contact.", path: "/guardianposse-grid/", action: "Visit the Grid" },
  { id: "ai-gov", name: "AI Governance Evidence", kind: "Records for AI use", description: "Keeps a reviewable record of how AI tools were used in your work, so a reviewer can follow what happened.", path: "/ai-governance-evidence/", action: "See AI Governance Evidence" },
  { id: "legal", name: "Verified Legal AI", kind: "Legal research support", description: "Helps legal teams organize research with sources kept close at hand for an attorney to check.", path: "/verified-legal-ai/", action: "See Verified Legal AI" },
  { id: "fpe", name: "Forward Plan Engine", kind: "Planning software", description: "Software for laying out upcoming work and seeing how plans change over time.", path: "/forward-plan-engine/", action: "See Forward Plan Engine" },
  { id: "crm", name: "Guardian CRM", kind: "Business development", description: "Tracks contacts, opportunities and follow-ups for business development teams.", path: "/guardian-crm/", action: "Open Guardian CRM", note: "Sign-in may be required" },
  { id: "talent", name: "Talent Scout", kind: "Recruiting", description: "A job board plus tools for finding and following up with candidates.", path: "/talent-scout/", action: "Visit Talent Scout" },
  { id: "wl", name: "Governance WhiteLabel", kind: "Your brand, our tools", description: "Put together a branded configuration of Guardian Posse tools for your organization. Separate from the CMMC White Label tester product.", path: "/sovereign-wl-composer/launch", action: "Open Governance WhiteLabel" },
  { id: "jacob", name: "Jacob Desktop Agent", kind: "Product information", description: "Learn about Jacob, a desktop assistant designed to run on your own machine. This page is product information, not an installer.", path: "/lsoa-desktop-agent/", action: "Read about Jacob" },
];

export const QUICK = [
  { label: "Start a project", path: "/dashboard", hub: false },
  { label: "Browse calculators", path: "/kojie-tools/", hub: true },
  { label: "Our services", path: "/services", hub: false },
  { label: "Talk to us", path: "/guardianposse-grid/contact", hub: true },
];

export const SERVICES = [
  { title: "CMMC readiness consulting", text: "Help scoping, finding gaps and preparing documents before a CMMC assessment, including pre-assessment walkthroughs." },
  { title: "CMMC and NIST 800-series support", text: "Turning NIST SP 800-171 and related guidance into procedures your team actually follows." },
  { title: "FedRAMP preparation", text: "Organizing boundaries, control write-ups and package structure for cloud offerings." },
  { title: "Penetration testing", text: "Scoped testing of networks, applications and settings, written up so engineers can act on it." },
  { title: "Managed cloud planning", text: "Plan hosting, access and change records for a defined workload. This site does not accept CUI." },
  { title: "Compliance software", text: "Tools that keep controls, evidence and review notes in one place." },
  { title: "Custom applications", text: "Purpose-built software, including engineering calculators that show their work." },
  { title: "AI and offline solutions", text: "AI-assisted tools with people reviewing the results, including options that run without internet. Scoped after provisioning." },
];

export const TEAM = [
  { id: "james-collins", name: "James (Kojie) Collins", initials: "JC", title: "Founder & Managing Partner", focus: "AI platform architecture and automation", bio: "Architect of the Guardian Posse platform, bringing years of software configuration management at Lockheed Martin to how our tools are built and released.", basis: "Self-reported" },
  { id: "travis-taylor", name: "Travis A. Taylor", initials: "TT", title: "CEO & Managing Partner", focus: "Cybersecurity, RMF and secure operations", bio: "A security leader with 18 years in management and 20 years of military service in risk, accreditation work and security operations.", basis: "Resume" },
  { id: "jeremy-millen", name: "Jeremy Millen", initials: "JM", title: "President & Managing Partner", focus: "Infrastructure design and business development", bio: "Leads infrastructure design and business development, drawing on a background that includes electronic warfare.", basis: "Self-reported" },
  { id: "greg-hyatt", name: "Greg Hyatt", initials: "GH", title: "COO & Managing Partner", focus: "Web and application delivery", bio: "More than 20 years building websites and applications, taking products from first idea to launch.", basis: "Resume" },
];
