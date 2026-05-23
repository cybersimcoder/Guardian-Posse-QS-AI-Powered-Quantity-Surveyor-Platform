// Radiological regulation references used across the nuclear calculators.
//
// This is a narrower, calculator-facing list than the CM-focused
// `src/lib/regCatalog.ts` (which is consumed by ConfigManagement.tsx).
// Both files are intentionally separate — the CM catalog needs Federal
// Register matching metadata that the calculators don't care about.

import type { RegRef } from "./types";

export const REGS: readonly RegRef[] = [
  {
    id: "10 CFR 20.1402",
    label: "10 CFR 20.1402 — Radiological criteria for unrestricted use",
    authority: "NRC",
    scope: "25 mrem/yr TEDE limit + ALARA for unrestricted release. Governing DCGL_W ceiling for MARSSIM Final Status Surveys.",
    libraryAnchor: "10-cfr-20-1402",
  },
  {
    id: "10 CFR 20 App. B",
    label: "10 CFR 20 Appendix B — Annual Limits on Intake (ALI) and DAC",
    authority: "NRC",
    scope: "ALI and DAC values for occupational airborne radionuclide intake.",
  },
  {
    id: "10 CFR 61.55",
    label: "10 CFR 61.55 — Waste Classification",
    authority: "NRC",
    scope: "Class A/B/C limits for LLW disposal. Table 1 long-lived, Table 2 short-lived. Sum-of-fractions across nuclides.",
    libraryAnchor: "10-cfr-61-55",
  },
  {
    id: "10 CFR 835",
    label: "10 CFR 835 — Occupational Radiation Protection (DOE)",
    authority: "DOE",
    scope: "DOE occupational radiological controls. App A DAC values, App D contamination groups for surface release.",
  },
  {
    id: "10 CFR 835 App. A",
    label: "10 CFR 835 Appendix A — DAC values",
    authority: "DOE",
    scope: "Derived Air Concentrations for DOE occupational airborne intake.",
  },
  {
    id: "10 CFR 835 App. D",
    label: "10 CFR 835 Appendix D — Surface contamination values",
    authority: "DOE",
    scope: "Removable/total surface contamination limits by group (TRU-α, other-α, β/γ, U-nat).",
  },
  {
    id: "49 CFR 173.435",
    label: "49 CFR 173.435 — A1/A2 transport values",
    authority: "DOT",
    scope: "A1/A2 radionuclide transport activity limits for Type A packaging.",
  },
  {
    id: "NUREG-1575",
    label: "NUREG-1575 (MARSSIM) — Multi-Agency Site Survey Investigation Manual",
    authority: "NRC",
    scope: "FSS survey design, sample sizes, WRS / Sign tests, elevated-measurement comparison.",
  },
  {
    id: "NUREG-1757",
    label: "NUREG-1757 — Consolidated Decommissioning Guidance",
    authority: "NRC",
    scope: "DCGL derivation, NUREG-recommended DCGL_W values (Vol. 2), decommissioning planning.",
  },
  {
    id: "DOE-STD-5400.5",
    label: "DOE-STD-5400.5 — Radiation Protection of the Public",
    authority: "DOE",
    scope: "Volumetric release screening levels (3 pCi/g TRU-α, 30 pCi/g β/γ).",
  },
] as const;

export function findReg(id: string): RegRef | undefined {
  return REGS.find((r) => r.id === id);
}
