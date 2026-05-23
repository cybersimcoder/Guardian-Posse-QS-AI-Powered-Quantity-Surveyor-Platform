import type { Skill } from "./types";

// Hand-curated skill set. Deliberately small and high-signal — the goal
// is for the AI scout to *recognise* these in a JD and bias its accept/
// reject loop, not to encyclopaedically enumerate every nuclear concept.
// Add as needed; never rename an id (saved contacts reference these).
export const SKILLS: readonly Skill[] = [
  // Nuclear D&D
  { id: "marssim", label: "MARSSIM survey design", disciplineIds: ["nuclear-dd", "radiation-protection"], reference: "NUREG-1575 Rev. 2" },
  { id: "dcgl", label: "DCGL derivation (DCGL_W / DCGL_EMC)", disciplineIds: ["nuclear-dd"], reference: "NUREG-1757 Vol. 2" },
  { id: "fss", label: "Final Status Survey planning & execution", disciplineIds: ["nuclear-dd"] },
  { id: "decom-cost-estimate", label: "Decommissioning cost estimating", disciplineIds: ["nuclear-dd", "project-controls"], reference: "10 CFR 50.75" },

  // Reactor engineering
  { id: "neutronics", label: "Neutronics & core physics", disciplineIds: ["reactor-engineering"] },
  { id: "thermal-hydraulics", label: "Thermal-hydraulics analysis", disciplineIds: ["reactor-engineering"] },
  { id: "10cfr50", label: "10 CFR 50 design basis & licensing", disciplineIds: ["reactor-engineering"], reference: "10 CFR 50" },
  { id: "smr-design", label: "SMR / advanced reactor design", disciplineIds: ["reactor-engineering"] },

  // I&C
  { id: "dcs-plc", label: "DCS / PLC integration", disciplineIds: ["instrumentation-controls"] },
  { id: "sis-isa84", label: "Safety Instrumented Systems (ISA-84 / IEC 61511)", disciplineIds: ["instrumentation-controls"], reference: "ISA-84.00.01 / IEC 61511" },
  { id: "loop-tuning", label: "Process loop tuning & performance", disciplineIds: ["instrumentation-controls"] },
  { id: "instrument-calibration", label: "Instrument calibration & verification", disciplineIds: ["instrumentation-controls"] },

  // Radiation Protection
  { id: "10cfr20", label: "10 CFR 20 radiation protection program", disciplineIds: ["radiation-protection", "nuclear-dd"], reference: "10 CFR 20" },
  { id: "10cfr835", label: "10 CFR 835 (DOE) occupational radiation protection", disciplineIds: ["radiation-protection"], reference: "10 CFR 835" },
  { id: "alara", label: "ALARA program management", disciplineIds: ["radiation-protection"] },
  { id: "dosimetry", label: "External & internal dosimetry analysis", disciplineIds: ["radiation-protection"] },

  // ICS cybersecurity
  { id: "10cfr73-54", label: "10 CFR 73.54 cyber security plan", disciplineIds: ["ics-cybersecurity"], reference: "10 CFR 73.54" },
  { id: "iec62443", label: "IEC 62443 (industrial cyber) program", disciplineIds: ["ics-cybersecurity"], reference: "IEC 62443" },
  { id: "nist-csf-2", label: "NIST CSF 2.0 implementation", disciplineIds: ["ics-cybersecurity"], reference: "NIST CSF 2.0" },
  { id: "purdue-model", label: "Purdue-model OT network architecture", disciplineIds: ["ics-cybersecurity"] },

  // Project controls
  { id: "p6", label: "Primavera P6 scheduling", disciplineIds: ["project-controls"] },
  { id: "evm", label: "Earned Value Management", disciplineIds: ["project-controls"], reference: "EIA-748 / EVMS" },
  { id: "aace-estimating", label: "AACE-aligned cost estimating", disciplineIds: ["project-controls"], reference: "AACE RP 18R-97" },
];

export function findSkill(id: string): Skill | undefined {
  return SKILLS.find((s) => s.id === id);
}

export function skillsForDiscipline(disciplineId: string): readonly Skill[] {
  return SKILLS.filter((s) => s.disciplineIds.includes(disciplineId as any));
}
