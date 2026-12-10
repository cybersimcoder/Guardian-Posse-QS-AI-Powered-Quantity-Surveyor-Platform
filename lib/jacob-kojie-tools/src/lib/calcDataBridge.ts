// ─────────────────────────────────────────────────────────────────────────────
// AutoSpec → Guardian / Kojie cross-app bridges (R12)
//
// Mirrors the writer-side architecture in
// `kojie-tools/src/lib/calcDataBridge.ts`:
//   • Each handoff goes through a `makeBridge<T>(key, name, validator)`
//     factory so the validator is a single source of truth used by both the
//     writer-side dev assertion and the (eventual) typed reader.
//   • `save()` runs the validator in development mode (`import.meta.env.DEV`)
//     and aborts the write with a console.error if the would-be payload
//     fails an invariant. Production behaviour is unchanged: the write
//     proceeds and the reader-side validator catches & self-heals.
//   • TTL is 24 hours — stale payloads are cleared on read.
//
// Two bridges are registered today; the registry-driven Active Bridges card
// in Guardian QS picks them up automatically once their entries are added
// to `bridgeReaders.ts::BRIDGE_REGISTRY`.
// ─────────────────────────────────────────────────────────────────────────────

const TTL_MS = 24 * 60 * 60 * 1000;

const v = {
  finiteNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x),
  posNum:      (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x > 0,
  nonNegNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0,
  nonNegInt:   (x: unknown): x is number  => typeof x === "number" && Number.isInteger(x) && x >= 0,
  str:         (x: unknown): x is string  => typeof x === "string",
  bool:        (x: unknown): x is boolean => typeof x === "boolean",
};

function save<T extends object>(
  key: string,
  data: T,
  validator?: (d: T & { _ts: number }) => boolean,
  bridgeName?: string,
): void {
  try {
    const payload = { ...data, _ts: Date.now() } as T & { _ts: number };
    if (import.meta.env.DEV && validator && !validator(payload)) {
      // eslint-disable-next-line no-console
      console.error(
        `[autospec calcDataBridge] writer-side validator FAILED for ${bridgeName ?? key}. ` +
        `Payload would be cleared on next read. Fix the writer.`,
        { key, payload },
      );
      return;
    }
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {}
}

function load<T>(key: string, validator: (d: T & { _ts: number }) => boolean): (T & { _ts: number }) | null {
  const clear = () => { try { localStorage.removeItem(key); } catch {} };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as T & { _ts?: unknown };
    if (typeof data !== "object" || data === null
        || typeof data._ts !== "number" || !Number.isFinite(data._ts)) { clear(); return null; }
    const typed = data as T & { _ts: number };
    if (Date.now() - typed._ts > TTL_MS) { clear(); return null; }
    if (!validator(typed)) { clear(); return null; }
    return typed;
  } catch { clear(); return null; }
}

function makeBridge<T extends object>(
  key: string,
  bridgeName: string,
  validator: (d: T & { _ts: number }) => boolean,
) {
  return {
    save:  (data: T) => save<T>(key, data, validator, bridgeName),
    load:  () => load<T>(key, validator),
    clear: () => { try { localStorage.removeItem(key); } catch {} },
  };
}

// ── SIL PFD → Guardian Risk Register ─────────────────────────────────────────
// IEC 61511 / ISA-84: pfdTotal > 0 (zero PFD is unphysical — every SIF has
// some failure probability). RRF = 1/PFD; when pfdTotal is so small the
// reciprocal would overflow to Infinity, the writer normalises it to `null`
// so the JSON round-trip is stable. silAchieved is the band string from
// silLevel() ("—", "a", "1", "2", "3", "4").
//
// dc_pct is the diagnostic coverage percentage; per IEC 61511 the UI caps
// it at 99 (a 100% DC claim is not credible without proof by analysis).
export interface SilPfdBridgeData {
  pfdTotal: number;
  silAchieved: string;
  /** Risk Reduction Factor = 1/PFD. `null` represents +Infinity for stable JSON. */
  rrf: number | null;
  mttfD_yr: number;
  arch: string;
  dc_pct: number;
  componentCount: number;
}

const K_SIL_PFD = "autospec_bridge_sil_pfd";

export const bridgeSilPfd = makeBridge<SilPfdBridgeData>(K_SIL_PFD, "bridgeSilPfd", (d) =>
  v.posNum(d.pfdTotal) && v.str(d.silAchieved)
  // RRF is either a positive finite number (typical) or null (Infinity-equivalent
  // when pfdTotal is at the floating-point floor — rare but legitimate).
  && (d.rrf === null || v.posNum(d.rrf))
  && v.posNum(d.mttfD_yr) && v.str(d.arch)
  && v.nonNegNum(d.dc_pct) && d.dc_pct <= 99
  && v.nonNegInt(d.componentCount) && d.componentCount > 0);

// ── PSM Applicability → Guardian Compliance Dashboard ────────────────────────
export interface PsmBridgeData {
  facilityName: string;
  psmTriggered: boolean;
  rmpTriggered: boolean;
  triggeredChems: string[];
  totalChemicals: number;
}

const K_PSM = "autospec_bridge_psm_applicability";

export const bridgePsm = makeBridge<PsmBridgeData>(K_PSM, "bridgePsm", (d) =>
  v.str(d.facilityName)
  && v.bool(d.psmTriggered) && v.bool(d.rmpTriggered)
  && Array.isArray(d.triggeredChems) && v.nonNegInt(d.totalChemicals)
  && d.triggeredChems.length <= d.totalChemicals
  && d.triggeredChems.every((c: unknown) => typeof c === "string" && c.length > 0)
  && (d.psmTriggered === (d.triggeredChems.length > 0))
  && (!d.rmpTriggered || d.psmTriggered));

// ── Air Sample → ALARA Calculator ─────────────────────────────────────────────
export const bridgeAirSample = makeBridge<{
  sampleId: string; building: string; location: string; workActivity: string;
  totalDacHrs: number; dacHrsWithPF: number; sampleHours: number;
  cedeEstimate_mrem: number; alphaAirConc_uCi_mL: number; betaAirConc_uCi_mL: number; pf: number;
}>("kt_bridge_air_sample", "bridgeAirSample", (d) =>
  v.str(d.sampleId) && v.nonNegNum(d.totalDacHrs) && v.nonNegNum(d.cedeEstimate_mrem));

// ── Dose Rate → ALARA Calculator ──────────────────────────────────────────────
export const bridgeDoseRate = makeBridge<{
  locationName: string; doseRateMremHr: number; stayTimeMin: number; doseMrem: number;
}>("kt_bridge_dose_rate", "bridgeDoseRate", (d) =>
  v.str(d.locationName) && v.nonNegNum(d.doseRateMremHr));

// ── Hotspot → ALARA Calculator ────────────────────────────────────────────────
export const bridgeHotspot = makeBridge<{
  surveyUnitName: string; status: string; dcglW: number; dcglEmc: number; unitLabel: string;
  totalMeasurements?: number; hotspotMeasurements?: number; weightedAvg?: number;
  fracOfDcglW?: number; emcExceedances?: number; surveyUnitArea_ft2?: number;
}>("kt_bridge_hotspot", "bridgeHotspot", (d) =>
  v.str(d.surveyUnitName) && v.nonNegNum(d.dcglW));

// ── ALARA Summary ─────────────────────────────────────────────────────────────
export const bridgeAlara = makeBridge<{
  totalMremYr: number; personType: string; pctOfLimit: number; locationCount: number;
  topLocationName: string; topLocationMremYr?: number;
  surveyUnitName?: string; status?: string; dcglW?: number; dcglEmc?: number; unitLabel?: string;
  totalMeasurements?: number; hotspotMeasurements?: number; weightedAvg?: number;
  fracOfDcglW?: number; emcExceedances?: number;
}>("kt_bridge_alara", "bridgeAlara", (d) =>
  v.nonNegNum(d.totalMremYr) && v.str(d.personType));

// ── DAC Calculator → Air Sample ───────────────────────────────────────────────
export const bridgeDac = makeBridge<{
  alphaDac_uCi_mL: number | null; alphaIsotope: string | null; alphaIsotopeName: string | null;
  betaDac_uCi_mL: number | null; betaIsotope: string | null; betaIsotopeName?: string | null;
  facility?: string | null; location?: string | null; inputMode?: string;
}>("kt_bridge_dac", "bridgeDac", (_d) => true);

// ── Nuclide → Cross-calc ──────────────────────────────────────────────────────
export const bridgeNuclide = makeBridge<{
  isotope: string; dcglW: number; dcglUnit: string; source: string;
}>("kt_bridge_nuclide", "bridgeNuclide", (d) =>
  v.str(d.isotope) && v.nonNegNum(d.dcglW));

// ── DCGL → Sign Test / WRS ────────────────────────────────────────────────────
export const bridgeDcgl = makeBridge<{
  isotope: string; dcglW: number; unit: string;
}>("kt_bridge_dcgl", "bridgeDcgl", (d) =>
  v.str(d.isotope) && v.nonNegNum(d.dcglW));

// ── MDA / Scan MDC ────────────────────────────────────────────────────────────
export const bridgeMda = makeBridge<{
  mdaDpm: number; lcDpm: number; efficiency: number; yieldFraction: number;
}>("kt_bridge_mda", "bridgeMda", (d) =>
  v.nonNegNum(d.mdaDpm) && v.nonNegNum(d.efficiency));

export const bridgeScanMdc = makeBridge<{
  mdc_dpm100: number; lc_dpm100: number; dcglW: number; surveyAdequate: boolean; probeLabel: string;
  ratio?: number;
}>("kt_bridge_scan_mdc", "bridgeScanMdc", (d) =>
  v.nonNegNum(d.mdc_dpm100) && v.str(d.probeLabel));

// ── Smear Analysis ────────────────────────────────────────────────────────────
export const bridgeSmear = makeBridge<{
  nuclide: string; ciM3: number; uciG: number; material: string;
}>("kt_bridge_smear", "bridgeSmear", (d) =>
  v.str(d.nuclide) && v.nonNegNum(d.ciM3));

export const bridgeSmearInput = makeBridge<{
  dpmPer100: number; groupId: string; groupLabel: string;
}>("kt_bridge_smear_input", "bridgeSmearInput", (d) =>
  v.nonNegNum(d.dpmPer100) && v.str(d.groupId));

// ── Waste Manifest ────────────────────────────────────────────────────────────
export interface WasteIsotope { symbol: string; concCiM3: number; fracA?: number; fracC?: number; }
export const bridgeWasteManifest = makeBridge<{
  containerId: string; classification: string; sumFracA: number; sumFracC: number;
  isotopes: WasteIsotope[]; totalIsotopes?: number;
}>("kt_bridge_waste_manifest", "bridgeWasteManifest", (d) =>
  v.str(d.classification) && v.nonNegNum(d.sumFracA));

// ── Decay Storage ─────────────────────────────────────────────────────────────
export const bridgeDecayStorage = makeBridge<{
  nuclide: string; initialConc_Ci_m3: number; currentClass: string;
  halfLifeYr: number; classA_limit_Ci_m3: number; timeToClassA_yr: number | null;
  volume_ft3?: number | null; decayConc_Ci_m3?: number | null; source?: string;
}>("kt_bridge_decay_storage", "bridgeDecayStorage", (d) =>
  v.str(d.nuclide) && v.nonNegNum(d.initialConc_Ci_m3));

// ── NDA Isotopes ──────────────────────────────────────────────────────────────
export const bridgeNdaIsotopes = makeBridge<{
  containerId: string; containerVolM3: number; isotopes: unknown[];
  wasteClass: string; sumFracA: number; sumFracC: number;
}>("kt_bridge_nda_isotopes", "bridgeNdaIsotopes", (d) =>
  v.str(d.containerId) && v.nonNegNum(d.sumFracA));

// ── Sample Size ───────────────────────────────────────────────────────────────
export const bridgeSampleSize = makeBridge<{
  nmin: number; isotope: string; dcglW: number;
}>("kt_bridge_sample_size", "bridgeSampleSize", (d) =>
  v.nonNegNum(d.nmin) && v.str(d.isotope));

// ── Hanger Schedule ───────────────────────────────────────────────────────────
export const bridgeHangerSchedule = makeBridge<{
  pipeNps: number; schedule: string; runLengthFt: number;
  numHangers: number; actualSpacingFt: number; perHangerLoadLb: number;
  rodSize?: string | number | null; rodCapLb?: number; rodUtilPct?: number;
  anchorSize?: string | null; seismicBracingRequired?: boolean;
}>("kt_bridge_hanger_schedule", "bridgeHangerSchedule", (d) =>
  v.nonNegNum(d.numHangers) && v.str(d.schedule));

// ── FDA Pathway ───────────────────────────────────────────────────────────────
export interface FdaPathwayBridgeData {
  pathway: string; deviceClass: string; predicate: string; novel: boolean; lifeSupport: boolean;
  exempt?: boolean;
}
export const bridgeFdaPathway = makeBridge<FdaPathwayBridgeData>(
  "kt_bridge_fda_pathway", "bridgeFdaPathway", (d) =>
  v.str(d.pathway) && v.str(d.deviceClass));

// ── ISO 14971 Risk Matrix ─────────────────────────────────────────────────────
export interface Iso14971BridgeData {
  severity: number; probability: number; region: string; score: number;
}
export const bridgeIso14971 = makeBridge<Iso14971BridgeData>(
  "kt_bridge_iso14971", "bridgeIso14971", (d) =>
  v.nonNegNum(d.severity) && v.str(d.region));

// ── EVM Dashboard ─────────────────────────────────────────────────────────────
export const bridgeEvm = makeBridge<{
  bac: number; pv: number; ev: number; ac: number;
  spi: number; cpi: number; eac: number; etc: number; vac: number;
  tcpi: number; sv: number; cv: number; pctComplete: number;
}>("kt_bridge_evm", "bridgeEvm", (d) =>
  v.nonNegNum(d.bac) && v.nonNegNum(d.pv));

// ── MTBF ──────────────────────────────────────────────────────────────────────
export const bridgeMtbf = makeBridge<{
  availability_pct: number; mtbf_hr: number; mttr_hr: number; failureRate: number;
}>("kt_bridge_mtbf", "bridgeMtbf", (d) =>
  v.nonNegNum(d.mtbf_hr));

// ── SLA Uptime ────────────────────────────────────────────────────────────────
export const bridgeSla = makeBridge<{
  slaPercent: number; downtimeYearMin: number; downtimeMonthMin: number;
}>("kt_bridge_sla", "bridgeSla", (d) =>
  v.nonNegNum(d.slaPercent) && d.slaPercent <= 100);

// ── Motor Assets ──────────────────────────────────────────────────────────────
export const bridgeMotors = makeBridge<{
  totalMotors: number; running: number; down: number; standby: number;
  vfdCount: number; pmDueSoon: number; pmOverdue: number;
}>("kt_bridge_motors", "bridgeMotors", (d) =>
  v.nonNegInt(d.totalMotors));

// ── Compliance Checker ────────────────────────────────────────────────────────
export interface FailedCheck { id?: string; checkId?: string; label: string; standard: string; citation?: string; }
export const bridgeCompliance = makeBridge<{
  totalChecks: number; passCount: number; failCount: number; failedChecks: FailedCheck[];
}>("kt_bridge_compliance", "bridgeCompliance", (d) =>
  v.nonNegInt(d.totalChecks));

// ── Fault Current ─────────────────────────────────────────────────────────────
export const bridgeFaultCurrent = makeBridge<{
  Isc_kA: number; voltage_V: number; phase: number | string; Isc_panel_kA: number;
}>("kt_bridge_fault_current", "bridgeFaultCurrent", (d) =>
  v.nonNegNum(d.Isc_kA));

// ── Arc Flash ─────────────────────────────────────────────────────────────────
export const bridgeArcFlash = makeBridge<{
  incidentEnergy_cal: number; ppeCat: number | string; ppeLabel: string;
  afbM: number; voltage_kV: number; cfgKey?: string;
}>("kt_bridge_arc_flash", "bridgeArcFlash", (d) =>
  v.nonNegNum(Number(d.incidentEnergy_cal)) && v.str(d.ppeLabel));

// ── CFR Part 11 Assessor ──────────────────────────────────────────────────────
export type Part11Verdict = string;
export const bridgeCfrPart11 = makeBridge<{
  totalControls: number; applicableCount: number; metCount: number;
  partialCount: number; notMetCount: number; naCount: number;
  weightedScorePct: number; verdict: string; inspectionReady?: boolean;
  failedControls?: unknown[];
}>("kt_bridge_cfr_part11", "bridgeCfrPart11", (d) =>
  v.nonNegInt(d.totalControls) && v.str(d.verdict));

// ── Guardian Context Banner ───────────────────────────────────────────────────
export interface GuardianContextBridgeData {
  source: string; summary: string; timestamp: number;
  facilityName?: string; projectId?: string;
  primaryIsotope?: string; dcglValues?: Record<string, number>; dcglUnits?: string;
}
export const bridgeGuardianContext = makeBridge<GuardianContextBridgeData>(
  "kt_bridge_guardian_context", "bridgeGuardianContext",
  (d) => v.str(d.source) && v.str(d.summary));
