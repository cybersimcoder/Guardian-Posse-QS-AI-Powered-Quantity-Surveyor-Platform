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

  // Embedded / RTOS — the skillset INTENT behind each named RTOS, not just the
  // product brand. The first entry is the real product portability boundary;
  // the rest are the specific targets the AI scout should recognise in a JD.
  { id: "portable-rtos-core", label: "OS-agnostic portable C/C++ real-time core (true portability boundary)", disciplineIds: ["embedded-rtos"], reference: "freestanding C/C++ — no heap / Linux / filesystem assumptions" },
  { id: "vxworks", label: "VxWorks / VxWorks Cert / VxWorks 653 RTOS development", disciplineIds: ["embedded-rtos"], reference: "Wind River VxWorks; ARINC 653 / DO-178C apply to the VxWorks 653 / Cert variants" },
  { id: "qnx", label: "QNX Neutrino / QNX OS for Safety", disciplineIds: ["embedded-rtos"], reference: "QNX Neutrino — POSIX PSE52" },
  { id: "integrity-178", label: "Green Hills INTEGRITY-178 separation-kernel RTOS", disciplineIds: ["embedded-rtos"], reference: "INTEGRITY-178 (separation kernel, DO-178C)" },
  { id: "lynxos-178", label: "LynxOS-178 safety-critical avionics RTOS", disciplineIds: ["embedded-rtos"], reference: "LynxOS-178 (DO-178C, FACE)" },
  { id: "zephyr", label: "Zephyr RTOS portability & CI board-breadth", disciplineIds: ["embedded-rtos"], reference: "Zephyr Project (Linux Foundation)" },
  { id: "freertos", label: "FreeRTOS low-footprint MCU development", disciplineIds: ["embedded-rtos"], reference: "FreeRTOS (AWS)" },
  { id: "threadx", label: "Eclipse ThreadX deeply-embedded RTOS", disciplineIds: ["embedded-rtos"], reference: "Eclipse ThreadX" },
  { id: "posix-rtos-port", label: "POSIX-like open-RTOS portability (NuttX / RTEMS)", disciplineIds: ["embedded-rtos"], reference: "Apache NuttX / RTEMS (space heritage)" },
  { id: "do178c-arinc653", label: "DO-178C / ARINC 653 safety-certifiable software", disciplineIds: ["embedded-rtos"], reference: "RTCA DO-178C / ARINC 653" },
  { id: "link16-tdl", label: "Link-16 / tactical data link terminal software", disciplineIds: ["embedded-rtos"], reference: "MIL-STD-6016 (Link-16 / TADIL-J)" },
];

export function findSkill(id: string): Skill | undefined {
  return SKILLS.find((s) => s.id === id);
}

export function skillsForDiscipline(disciplineId: string): readonly Skill[] {
  return SKILLS.filter((s) => s.disciplineIds.includes(disciplineId as any));
}
