import type { Discipline } from "./types";

// The disciplines Talent Scout is *opinionated* about. These show up in
// the marketing copy, the sitemap (one URL per discipline filter), the
// llms.txt "What we cover" section, and the per-page JSON-LD
// `occupationalCategory`. Order is the order they appear in any UI that
// renders the full list.
export const DISCIPLINES: readonly Discipline[] = [
  {
    id: "nuclear-dd",
    label: "Nuclear D&D",
    blurb:
      "Decontamination & decommissioning of commercial reactors, federal weapons-complex sites, and research facilities under MARSSIM and 10 CFR Part 20 release criteria.",
    occupationalCategory: "19-2042 — Nuclear Engineers / Health Physicists",
    keywords: [
      "MARSSIM surveyor jobs",
      "nuclear decommissioning recruiter",
      "DOE EM contractor hiring",
      "FSS final status survey",
      "DCGL release criteria",
    ],
  },
  {
    id: "reactor-engineering",
    label: "Reactor Engineering",
    blurb:
      "Operating-reactor support and new-build engineering for PWR, BWR, and small modular reactors — neutronics, thermal-hydraulics, fuel, and 10 CFR 50 design basis work.",
    occupationalCategory: "17-2161 — Nuclear Engineers",
    keywords: [
      "reactor engineer jobs",
      "core design engineer",
      "SMR engineering hiring",
      "nuclear fuel engineer",
      "10 CFR 50 design basis",
    ],
  },
  {
    id: "instrumentation-controls",
    label: "Instrumentation & Controls",
    blurb:
      "I&C engineers and technicians for process plants, power generation, and industrial automation — DCS/PLC integration, safety instrumented systems, and loop performance.",
    occupationalCategory: "17-2070 — Electrical & Electronics Engineers",
    keywords: [
      "I&C engineer jobs",
      "instrumentation technician",
      "DCS PLC integrator",
      "safety instrumented systems",
      "ISA-84 SIS engineer",
    ],
  },
  {
    id: "radiation-protection",
    label: "Radiation Protection",
    blurb:
      "Health physicists, RadCon technicians, and dosimetry analysts working under 10 CFR 20, 10 CFR 835, and DOE-STD-1098 in commercial-power, DOE-complex, and medical-isotope environments.",
    occupationalCategory: "19-1042 — Medical Scientists / 19-2042 Health Physicists",
    keywords: [
      "health physicist jobs",
      "radiation protection technician",
      "10 CFR 20 jobs",
      "dosimetry analyst",
      "ALARA engineer",
    ],
  },
  {
    id: "ics-cybersecurity",
    label: "ICS Cybersecurity",
    blurb:
      "Industrial control system, operational technology, and critical-infrastructure cybersecurity — 10 CFR 73.54, IEC 62443, NIST CSF 2.0, and Purdue-model network architecture roles.",
    occupationalCategory: "15-1212 — Information Security Analysts",
    keywords: [
      "ICS cybersecurity engineer",
      "OT cybersecurity jobs",
      "10 CFR 73.54 hiring",
      "IEC 62443 engineer",
      "critical infrastructure cyber",
    ],
  },
  {
    id: "project-controls",
    label: "Project Controls",
    blurb:
      "Schedulers, cost engineers, EVM analysts, and PMOs supporting capital nuclear, energy, and infrastructure projects — Primavera P6, Earned Value Management, and AACE-aligned cost estimating.",
    occupationalCategory: "13-1082 — Project Management Specialists",
    keywords: [
      "project controls jobs",
      "scheduler P6",
      "EVM analyst",
      "cost engineer AACE",
      "PMO analyst nuclear",
    ],
  },
  {
    // Real-time embedded systems for mission-critical and safety-/security-
    // certifiable platforms. The skillset intent (not just product names) is:
    // own the OS-agnostic portable C/C++ core first (the true portability
    // boundary — no heap/Linux/filesystem assumptions), then prove it on the
    // RTOS the platform actually uses. Commercial defaults are VxWorks and QNX;
    // open RTOS (Zephyr/FreeRTOS) are the cheap early-integration harness;
    // INTEGRITY-178 / LynxOS-178 only when high-assurance avionics certification
    // is required. Tactical data link (Link-16) terminal-class work sits here.
    id: "embedded-rtos",
    label: "Embedded / RTOS",
    blurb:
      "Real-time embedded software for mission-critical and safety-certifiable platforms — OS-agnostic portable C/C++ cores, commercial RTOS (VxWorks, QNX), open RTOS (Zephyr, FreeRTOS), high-assurance separation-kernel/avionics targets (INTEGRITY-178, LynxOS-178), and Link-16 tactical-data-link terminal work.",
    occupationalCategory: "15-1252 — Software Developers (Embedded / Firmware)",
    keywords: [
      "embedded firmware engineer jobs",
      "RTOS software engineer",
      "VxWorks / QNX developer",
      "Zephyr FreeRTOS firmware",
      "DO-178C avionics software",
    ],
  },
  {
    // Satellite, LEO/MEO/GEO spacecraft, ground-segment, and launch-vehicle
    // engineering. Covers RF/link-budget, TT&C, GNC, onboard compute/FPGA,
    // payload software, ground-station operations, and smallsat / CubeSat
    // mission design. Distinct from Embedded/RTOS (which focuses on the
    // OS-portability boundary) — this vertical is mission-system, not
    // platform-OS. Telemetry attestation and CMMC requirements for government
    // constellation customers (e.g. Starshield-class programs) sit here.
    id: "satellite-leo",
    label: "Satellite / LEO",
    blurb:
      "Spacecraft, ground-segment, and launch-vehicle engineering for LEO, MEO, and GEO missions — RF / link-budget, TT&C, GNC, onboard FPGA / payload software, ground-station operations, smallsat / CubeSat mission design, and government-constellation (Starshield-class) CMMC compliance roles.",
    occupationalCategory: "17-2011 — Aerospace Engineers / Spacecraft Systems",
    keywords: [
      "satellite engineer jobs",
      "ground segment engineer",
      "spacecraft GNC engineer",
      "smallsat CubeSat hiring",
      "TT&C systems engineer",
    ],
  },
];

export function findDiscipline(id: string): Discipline | undefined {
  return DISCIPLINES.find((d) => d.id === id);
}
