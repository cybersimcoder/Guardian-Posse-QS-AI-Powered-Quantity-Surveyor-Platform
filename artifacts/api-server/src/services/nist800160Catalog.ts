/**
 * NIST SP 800-160 Rev. 1 alignment catalog.
 *
 * These are engineering guidance and native systems-engineering elements. They
 * are deliberately not NIST SP 800-53 controls or a control crosswalk.
 */
export type Nist160Volume = "v1" | "v2";

export const NIST_800_160_SOURCES = {
  v1: {
    volume: "v1" as const,
    title: "Engineering Trustworthy Secure Systems",
    revision: "Rev. 1",
    url: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-160v1r1.pdf",
    landingUrl: "https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final",
    sha256: "eced250e47e542698ddfd5e72bd7feae14268e72a1e9ea49af9984c0e01ff7b8",
  },
  v2: {
    volume: "v2" as const,
    title: "Developing Cyber-Resilient Systems",
    revision: "Rev. 1",
    url: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-160v2r1.pdf",
    landingUrl: "https://csrc.nist.gov/pubs/sp/800/160/v2/r1/final",
    sha256: "d3e9830faadfd1e7a43392194320c5203935c3d7f30f78896b55a8a53e0f0b15",
  },
} as const;

export interface LifeCycleProcess {
  id: `${"H" | "I" | "J" | "K"}.${number}`;
  name: string;
  locator: `Appendix ${"H" | "I" | "J" | "K"}`;
}

const process = (id: LifeCycleProcess["id"], name: string, locator: LifeCycleProcess["locator"]): LifeCycleProcess =>
  ({ id, name, locator });

export const VOLUME_1_PROCESS_GROUPS = [
  {
    name: "Technical Processes",
    locator: "Appendix H" as const,
    processes: [
      process("H.1", "Business or Mission Analysis", "Appendix H"),
      process("H.2", "Stakeholder Needs and Requirements Definition", "Appendix H"),
      process("H.3", "System Requirements Definition", "Appendix H"),
      process("H.4", "System Architecture Definition", "Appendix H"),
      process("H.5", "Design Definition", "Appendix H"),
      process("H.6", "System Analysis", "Appendix H"),
      process("H.7", "Implementation", "Appendix H"),
      process("H.8", "Integration", "Appendix H"),
      process("H.9", "Verification", "Appendix H"),
      process("H.10", "Transition", "Appendix H"),
      process("H.11", "Validation", "Appendix H"),
      process("H.12", "Operation", "Appendix H"),
      process("H.13", "Maintenance", "Appendix H"),
      process("H.14", "Disposal", "Appendix H"),
    ],
  },
  {
    name: "Technical Management Processes",
    locator: "Appendix I" as const,
    processes: [
      process("I.1", "Project Planning", "Appendix I"),
      process("I.2", "Project Assessment and Control", "Appendix I"),
      process("I.3", "Decision Management", "Appendix I"),
      process("I.4", "Risk Management", "Appendix I"),
      process("I.5", "Configuration Management", "Appendix I"),
      process("I.6", "Information Management", "Appendix I"),
      process("I.7", "Measurement", "Appendix I"),
      process("I.8", "Quality Assurance", "Appendix I"),
    ],
  },
  {
    name: "Organizational Project-Enabling Processes",
    locator: "Appendix J" as const,
    processes: [
      process("J.1", "Life Cycle Model Management", "Appendix J"),
      process("J.2", "Infrastructure Management", "Appendix J"),
      process("J.3", "Portfolio Management", "Appendix J"),
      process("J.4", "Human Resource Management", "Appendix J"),
      process("J.5", "Quality Management", "Appendix J"),
      process("J.6", "Knowledge Management", "Appendix J"),
    ],
  },
  {
    name: "Agreement Processes",
    locator: "Appendix K" as const,
    processes: [
      process("K.1", "Acquisition", "Appendix K"),
      process("K.2", "Supply", "Appendix K"),
    ],
  },
] as const;

export const VOLUME_2_GOALS = [
  { name: "Anticipate", description: "Maintain a state of informed preparedness." },
  { name: "Withstand", description: "Continue essential mission or business functions despite adverse conditions." },
  { name: "Recover", description: "Restore mission or business functions during and after an adverse event." },
  { name: "Adapt", description: "Modify mission or business functions and supporting capabilities to address predicted changes." },
] as const;

export const VOLUME_2_OBJECTIVES = [
  "Prevent", "Prepare", "Continue", "Constrain", "Reconstitute", "Understand", "Transform", "Re-architect",
] as const;

export const VOLUME_2_TECHNIQUES = [
  "Adaptive Response", "Analytic Monitoring", "Contextual Awareness", "Coordinated Protection",
  "Deception", "Diversity", "Dynamic Positioning", "Non-Persistence", "Privilege Restriction",
  "Realignment", "Redundancy", "Segmentation", "Substantiated Integrity", "Unpredictability",
] as const;

export function getNist800160Catalog() {
  return {
    kind: "engineering-guidance",
    notControls: true,
    sources: NIST_800_160_SOURCES,
    v1: { processGroups: VOLUME_1_PROCESS_GROUPS },
    v2: { goals: VOLUME_2_GOALS, objectives: VOLUME_2_OBJECTIVES, techniques: VOLUME_2_TECHNIQUES },
  };
}

/** Drift guard used by tests and startup checks; no SP 800-53 identifiers belong here. */
export function validateNist800160Catalog(): string[] {
  const errors: string[] = [];
  if (VOLUME_1_PROCESS_GROUPS.length !== 4) errors.push("Vol 1 must have four process groups");
  if (VOLUME_2_GOALS.length !== 4) errors.push("Vol 2 must have four goals");
  if (VOLUME_2_TECHNIQUES.length !== 14) errors.push("Vol 2 must have fourteen techniques");
  const serialized = JSON.stringify(getNist800160Catalog());
  if (/\b(?:AC|AT|AU|CA|CM|CP|IA|IR|MA|MP|PE|PL|PS|RA|SA|SC|SI|SR)-\d+\b/.test(serialized)) {
    errors.push("Catalog must not contain SP 800-53 control identifiers");
  }
  return errors;
}