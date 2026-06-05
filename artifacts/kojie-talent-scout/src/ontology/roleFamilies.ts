import type { RoleFamily } from "./types";

// Job-family taxonomy. Used by:
//  - the Jobs page free-text → suggested-discipline mapper (via `aliases`)
//  - the AI scout's "did this candidate's title plausibly belong in this
//    role family?" filter
//  - the per-discipline JSON-LD / llms.txt summary
// Skill ids are TYPICAL, not required — don't reject a candidate just
// because their JD didn't enumerate every typicalSkillId.
export const ROLE_FAMILIES: readonly RoleFamily[] = [
  // ── Nuclear D&D ──────────────────────────────────────────────────
  {
    id: "marssim-surveyor",
    label: "MARSSIM Surveyor",
    disciplineId: "nuclear-dd",
    class: "technician",
    typicalSkillIds: ["marssim", "fss", "10cfr20"],
    aliases: ["FSS surveyor", "decommissioning surveyor", "radiological surveyor"],
  },
  {
    id: "decommissioning-engineer",
    label: "Decommissioning Engineer",
    disciplineId: "nuclear-dd",
    class: "engineer",
    typicalSkillIds: ["marssim", "dcgl", "decom-cost-estimate", "10cfr20"],
    aliases: ["D&D engineer", "decommissioning project engineer"],
  },

  // ── Reactor Engineering ──────────────────────────────────────────
  {
    id: "reactor-engineer",
    label: "Reactor Engineer",
    disciplineId: "reactor-engineering",
    class: "engineer",
    typicalSkillIds: ["neutronics", "thermal-hydraulics", "10cfr50"],
    aliases: ["core design engineer", "nuclear fuel engineer", "reactor physics engineer"],
  },
  {
    id: "smr-design-engineer",
    label: "SMR Design Engineer",
    disciplineId: "reactor-engineering",
    class: "engineer",
    typicalSkillIds: ["smr-design", "10cfr50"],
    aliases: ["advanced reactor engineer", "small modular reactor engineer"],
  },

  // ── I&C ──────────────────────────────────────────────────────────
  {
    id: "ic-engineer",
    label: "I&C Engineer",
    disciplineId: "instrumentation-controls",
    class: "engineer",
    typicalSkillIds: ["dcs-plc", "sis-isa84", "loop-tuning"],
    aliases: ["instrumentation engineer", "controls engineer", "automation engineer"],
  },
  {
    id: "ic-technician",
    label: "I&C Technician",
    disciplineId: "instrumentation-controls",
    class: "technician",
    typicalSkillIds: ["instrument-calibration", "loop-tuning"],
    aliases: ["instrument tech", "calibration technician"],
  },

  // ── Radiation Protection ─────────────────────────────────────────
  {
    id: "health-physicist",
    label: "Health Physicist",
    disciplineId: "radiation-protection",
    class: "scientist",
    typicalSkillIds: ["10cfr20", "10cfr835", "alara", "dosimetry"],
    aliases: ["radiation safety officer", "RSO", "senior health physicist"],
  },
  {
    id: "radcon-tech",
    label: "RadCon Technician",
    disciplineId: "radiation-protection",
    class: "technician",
    typicalSkillIds: ["10cfr20", "alara"],
    aliases: ["radiation protection tech", "RP tech", "RCT"],
  },

  // ── ICS Cybersecurity ────────────────────────────────────────────
  {
    id: "ics-cyber-engineer",
    label: "ICS / OT Cybersecurity Engineer",
    disciplineId: "ics-cybersecurity",
    class: "engineer",
    typicalSkillIds: ["10cfr73-54", "iec62443", "purdue-model"],
    aliases: ["OT security engineer", "industrial cyber engineer", "control system security engineer"],
  },
  {
    id: "cyber-analyst",
    label: "Cybersecurity Analyst (Critical Infrastructure)",
    disciplineId: "ics-cybersecurity",
    class: "specialist",
    typicalSkillIds: ["nist-csf-2", "iec62443"],
    aliases: ["security analyst critical infrastructure", "SOC analyst OT"],
  },

  // ── Project Controls ─────────────────────────────────────────────
  {
    id: "scheduler",
    label: "Project Scheduler",
    disciplineId: "project-controls",
    class: "specialist",
    typicalSkillIds: ["p6", "evm"],
    aliases: ["planner/scheduler", "P6 scheduler"],
  },
  {
    id: "cost-engineer",
    label: "Cost Engineer",
    disciplineId: "project-controls",
    class: "engineer",
    typicalSkillIds: ["aace-estimating", "evm"],
    aliases: ["cost estimator", "estimating engineer"],
  },

  // ── Embedded / RTOS ──────────────────────────────────────────────
  {
    id: "embedded-rtos-engineer",
    label: "Embedded / RTOS Engineer",
    disciplineId: "embedded-rtos",
    class: "engineer",
    typicalSkillIds: ["portable-rtos-core", "vxworks", "qnx", "freertos"],
    aliases: ["firmware engineer", "embedded software engineer", "real-time software engineer", "RTOS developer"],
  },
  {
    id: "avionics-software-engineer",
    label: "Avionics / Safety-Critical Software Engineer",
    disciplineId: "embedded-rtos",
    class: "engineer",
    typicalSkillIds: ["do178c-arinc653", "integrity-178", "lynxos-178", "vxworks"],
    aliases: ["DO-178C software engineer", "safety-critical software engineer", "avionics software developer"],
  },
];

export function findRoleFamily(id: string): RoleFamily | undefined {
  return ROLE_FAMILIES.find((r) => r.id === id);
}

export function roleFamiliesForDiscipline(disciplineId: string): readonly RoleFamily[] {
  return ROLE_FAMILIES.filter((r) => r.disciplineId === disciplineId);
}
