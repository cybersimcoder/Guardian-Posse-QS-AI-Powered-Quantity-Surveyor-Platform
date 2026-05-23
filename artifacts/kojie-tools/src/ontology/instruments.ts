// Detector presets shared by MDA / scan-planning / data-normalizer calculators.
// Values match the originals previously hard-coded in MdaCalculator and
// ScanPlanner — change them here, in one place, when manufacturer specs
// update.

import type { Instrument } from "./types";

export const INSTRUMENTS: readonly Instrument[] = [
  {
    id: "ludlum-44-9",
    label: "Ludlum 44-9 — Pancake GM",
    kind: "gm-pancake",
    area_cm2: 15.5,
    efficiency4pi: 0.20,
    suitableFor: ["beta", "gamma"],
    notes: "Standard β/γ surface survey probe. Not for α; not for low-energy β (H-3, Fe-55).",
  },
  {
    id: "nai-2x2",
    label: "2×2″ NaI(Tl) scintillator",
    kind: "nai",
    area_cm2: 20.3,
    efficiency4pi: 0.30,
    suitableFor: ["gamma"],
    notes: "Common scan detector for Cs-137, Co-60, Am-241 (59 keV).",
  },
  {
    id: "zns-alpha",
    label: "ZnS(Ag) α scintillator",
    kind: "zns-alpha",
    area_cm2: 100,
    efficiency4pi: 0.15,
    suitableFor: ["alpha"],
    notes: "Required for Pu, Am, U surface surveys.",
  },
  {
    id: "lsc",
    label: "Liquid Scintillation Counter",
    kind: "lsc",
    efficiency4pi: 0.55,
    suitableFor: ["beta"],
    notes: "Only path for H-3, C-14, Fe-55, Ni-63 quantification.",
  },
  {
    id: "hpge",
    label: "HPGe γ-spectrometer",
    kind: "hpge",
    efficiency4pi: 0.30,
    suitableFor: ["gamma"],
    notes: "Isotope-specific quantification — Eu-152/154, Cs-137, Co-60.",
  },
] as const;

export function findInstrument(id: string): Instrument | undefined {
  return INSTRUMENTS.find((i) => i.id === id);
}
