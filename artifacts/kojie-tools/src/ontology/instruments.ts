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
    scanArea_cm2: 15.5,
    scanEfficiency: 0.25,
    scanNote: "Standard MARSSIM beta scan probe. C-14 beta ≤ 156 keV max — use at ≤1 cm from surface.",
    suitableFor: ["beta", "gamma"],
    notes: "Standard β/γ surface survey probe. Not for α; not for low-energy β (H-3, Fe-55).",
  },
  {
    id: "lnd-489",
    label: "LND-489 — Gas-flow Proportional",
    kind: "proportional",
    area_cm2: 14.5,
    efficiency4pi: 0.30,
    scanArea_cm2: 14.5,
    scanEfficiency: 0.30,
    scanNote: "Alpha/beta proportional counter. Alpha efficiency ~30%, beta ~35% for most geometries.",
    suitableFor: ["alpha", "beta"],
    notes: "Dual α/β proportional counter — alpha and beta channels resolved by pulse height.",
  },
  {
    id: "nai-2x2",
    label: "2×2″ NaI(Tl) scintillator",
    kind: "nai",
    area_cm2: 20.3,
    efficiency4pi: 0.30,
    scanArea_cm2: 20.3,
    scanEfficiency: 0.15,
    scanNote: "For gamma emitters (Cs-137, Co-60). Quoted efficiency is geometry-dependent.",
    suitableFor: ["gamma"],
    notes: "Common scan detector for Cs-137, Co-60, Am-241 (59 keV).",
  },
  {
    id: "zns-alpha",
    label: "ZnS(Ag) α scintillator",
    kind: "zns-alpha",
    area_cm2: 100,
    efficiency4pi: 0.15,
    scanArea_cm2: 50,
    scanEfficiency: 0.45,
    scanNote: "Alpha-only. ~45% efficiency for Pu-239, Am-241 if surface is dry and accessible.",
    suitableFor: ["alpha"],
    notes: "Required for Pu, Am, U surface surveys. 100 cm² is the 4π reference area; typical hand-held wand is 50 cm² effective scan footprint.",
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
