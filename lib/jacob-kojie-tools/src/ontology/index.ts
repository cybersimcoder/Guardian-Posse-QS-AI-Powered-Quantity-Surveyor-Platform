// Public ontology surface — import from "@/ontology" everywhere.
// Calculators must never reach into types.ts / isotopes.ts directly
// for cross-cutting data; go through the helpers exported here so we
// can change the underlying storage later without rewriting every page.

export type {
  Nuclide,
  Instrument,
  RegRef,
  RadiationType,
  SurfaceGroup,
  WasteClassTable,
  DetectorKind,
} from "./types";

export {
  NUCLIDES,
  ISOTOPES_REVISION,
  findNuclide,
  nuclidesWithDCGL,
  nuclidesWithDAC,
  nuclidesInWasteClassTable,
  nuclidesWithVolumetricScreen,
} from "./isotopes";

export { INSTRUMENTS, findInstrument } from "./instruments";
export { REGS, findReg as findRadReg } from "./regulations";
