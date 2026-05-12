// ─────────────────────────────────────────────────────────────────────────────
// Guardian QS — shared cross-app bridge readers (Kojie Tools → Guardian QS).
//
// This module mirrors the writer-side validation in
// `kojie-tools/src/lib/calcDataBridge.ts`. Each reader enforces the same
// physical and regulatory invariants on the consumer side so corrupt or
// physically-impossible payloads cannot leak into Guardian QS safety
// pipelines (risk register, ALARA dose tracking, supply-chain PPE
// procurement, LLRW manifest export). On semantic failure the entry is
// removed from localStorage and `null` is returned — the same self-healing
// policy used on the writer side.
//
// Six call sites previously held ~400 lines of duplicated ad-hoc validation
// with subtly different rules. Centralising here eliminates the divergence
// and gives every consumer the same regulatory guardrails.
// ─────────────────────────────────────────────────────────────────────────────

const TTL_MS = 24 * 60 * 60 * 1000;

// ── Validator primitives ─────────────────────────────────────────────────────
// All numeric helpers reject NaN, ±Infinity and non-number types up front.
const v = {
  finiteNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x),
  posNum:      (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x > 0,
  nonNegNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0,
  nonNegInt:   (x: unknown): x is number  => typeof x === "number" && Number.isInteger(x) && x >= 0,
  posInt:      (x: unknown): x is number  => typeof x === "number" && Number.isInteger(x) && x > 0,
  /** [0,100] for percentages (availability, SLA, fractions). */
  percent:     (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 100,
  str:         (x: unknown): x is string  => typeof x === "string",
  nonEmptyStr: (x: unknown): x is string  => typeof x === "string" && x.length > 0,
  bool:        (x: unknown): x is boolean => typeof x === "boolean",
};

/**
 * Mixed absolute + relative float comparison for cross-field identity checks.
 * |a-b| ≤ max(absTol, relTol·max(|a|,|b|)).
 */
function approxEq(a: number, b: number, absTol = 1e-6, relTol = 1e-6): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= Math.max(absTol, relTol * Math.max(Math.abs(a), Math.abs(b)));
}

/**
 * Generic loader: reads `key`, parses, enforces _ts/TTL, then runs the
 * supplied semantic validator. Removes the entry on any failure.
 */
function loadValidated<T>(
  key: string,
  validator: (d: T & { _ts: number }) => boolean,
): (T & { _ts: number }) | null {
  const clear = () => { try { localStorage.removeItem(key); } catch {} };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as T & { _ts?: unknown };
    if (typeof data !== "object" || data === null
        || typeof data._ts !== "number" || !Number.isFinite(data._ts)) {
      clear(); return null;
    }
    const typed = data as T & { _ts: number };
    if (Date.now() - typed._ts > TTL_MS) { clear(); return null; }
    if (!validator(typed)) { clear(); return null; }
    return typed;
  } catch { clear(); return null; }
}

// ─── EVM (kojie_bridge_evm) ──────────────────────────────────────────────────
export interface EvmBridge {
  bac: number; pv: number; ev: number; ac: number;
  spi: number; cpi: number;
  eac: number; etc: number; vac: number; tcpi: number;
  sv:  number; cv:  number; pctComplete: number;
  periods?: number;
  _ts: number;
}
export function readEvmBridge(): EvmBridge | null {
  return loadValidated<EvmBridge>("kojie_bridge_evm", (d) =>
    v.nonNegNum(d.bac) && v.nonNegNum(d.pv) && v.nonNegNum(d.ev) && v.nonNegNum(d.ac)
    && v.nonNegNum(d.spi) && v.nonNegNum(d.cpi)
    && v.finiteNum(d.eac) && v.finiteNum(d.etc) && v.finiteNum(d.vac) && v.finiteNum(d.tcpi)
    && v.finiteNum(d.sv) && v.finiteNum(d.cv) && v.nonNegNum(d.pctComplete)
    && (d.periods === undefined || v.nonNegInt(d.periods)));
}

// ─── Compliance (kojie_bridge_compliance) ────────────────────────────────────
export interface FailedCheck { checkId: string; label: string; standard: string; citation: string }
export interface ComplianceBridge {
  totalChecks: number; passCount: number; failCount: number;
  failedChecks: FailedCheck[];
  _ts: number;
}
export function readComplianceBridge(): ComplianceBridge | null {
  return loadValidated<ComplianceBridge>("kojie_bridge_compliance", (d) =>
    v.nonNegInt(d.totalChecks) && v.nonNegInt(d.passCount) && v.nonNegInt(d.failCount)
    && Array.isArray(d.failedChecks)
    // Writer accumulation invariant: pass + fail = total.
    && d.passCount + d.failCount === d.totalChecks
    && d.failedChecks.length === d.failCount
    && d.failedChecks.every(f =>
      f && typeof f === "object"
      && v.str(f.checkId) && v.str(f.label) && v.str(f.standard) && v.str(f.citation)));
}

// ─── Arc Flash (kojie_bridge_arc_flash) ──────────────────────────────────────
// Voltage must be > 0 kV; energy and AFB ≥ 0 (≥ 0 valid for Cat 0 work).
export interface ArcFlashBridge {
  incidentEnergy_cal: number;
  ppeCat: string; ppeLabel: string;
  afbM: number; voltage_kV: number;
  cfgKey: string;
  _ts: number;
}
export function readArcFlashBridge(): ArcFlashBridge | null {
  return loadValidated<ArcFlashBridge>("kojie_bridge_arc_flash", (d) =>
    v.nonNegNum(d.incidentEnergy_cal) && v.str(d.ppeCat) && v.str(d.ppeLabel)
    && v.nonNegNum(d.afbM) && v.posNum(d.voltage_kV) && v.str(d.cfgKey));
}

// ─── MTBF (kojie_bridge_mtbf) ────────────────────────────────────────────────
export interface MtbfBridge {
  availability_pct: number;
  mtbf_hr: number; mttr_hr: number;
  failureRate: number;
  _ts: number;
}
export function readMtbfBridge(): MtbfBridge | null {
  return loadValidated<MtbfBridge>("kojie_bridge_mtbf", (d) =>
    v.percent(d.availability_pct) && v.posNum(d.mtbf_hr)
    && v.nonNegNum(d.mttr_hr) && v.nonNegNum(d.failureRate));
}

// ─── SLA (kojie_bridge_sla) ──────────────────────────────────────────────────
export interface SlaBridge {
  slaPercent: number;
  downtimeYearMin: number;
  downtimeMonthMin: number;
  _ts: number;
}
export function readSlaBridge(): SlaBridge | null {
  return loadValidated<SlaBridge>("kojie_bridge_sla", (d) =>
    v.percent(d.slaPercent) && v.nonNegNum(d.downtimeYearMin) && v.nonNegNum(d.downtimeMonthMin)
    // Annual ≥ monthly for the same SLA.
    && d.downtimeYearMin + 1e-6 >= d.downtimeMonthMin);
}

// ─── Motors (kojie_bridge_motors) ────────────────────────────────────────────
export interface MotorBridge {
  totalMotors: number; running: number; down: number; standby: number;
  vfdCount: number; pmDueSoon: number; pmOverdue: number;
  _ts: number;
}
export function readMotorBridge(): MotorBridge | null {
  return loadValidated<MotorBridge>("kojie_bridge_motors", (d) =>
    v.nonNegInt(d.totalMotors) && v.nonNegInt(d.running) && v.nonNegInt(d.down)
    && v.nonNegInt(d.standby) && v.nonNegInt(d.vfdCount)
    && v.nonNegInt(d.pmDueSoon) && v.nonNegInt(d.pmOverdue)
    && d.running   <= d.totalMotors && d.down      <= d.totalMotors
    && d.standby   <= d.totalMotors && d.vfdCount  <= d.totalMotors
    && d.pmDueSoon <= d.totalMotors && d.pmOverdue <= d.totalMotors
    && d.running + d.down + d.standby <= d.totalMotors);
}

// ─── Dose Rate (kojie_bridge_dose_rate) ──────────────────────────────────────
export interface DoseRateBridge {
  locationName: string;
  doseRateMremHr: number; stayTimeMin: number; doseMrem: number;
  _ts: number;
}
export function readDoseRateBridge(): DoseRateBridge | null {
  return loadValidated<DoseRateBridge>("kojie_bridge_dose_rate", (d) =>
    v.str(d.locationName) && v.nonNegNum(d.doseRateMremHr)
    && v.nonNegNum(d.stayTimeMin) && v.nonNegNum(d.doseMrem));
}

// ─── Hotspot (kojie_bridge_hotspot) ──────────────────────────────────────────
// MARSSIM §8.5: DCGL_EMC ≥ DCGL_W (Area Factor ≥ 1). Subset counts ≤ total.
export interface HotspotBridge {
  surveyUnitName: string; status: string;
  dcglW: number; dcglEmc: number; unitLabel: string;
  surveyUnitArea_ft2: number;
  totalMeasurements: number; hotspotMeasurements: number; emcExceedances: number;
  weightedAvg: number; fracOfDcglW: number;
  _ts: number;
}
export function readHotspotBridge(): HotspotBridge | null {
  return loadValidated<HotspotBridge>("kojie_bridge_hotspot", (d) =>
    v.str(d.surveyUnitName) && v.nonEmptyStr(d.status)
    && v.posNum(d.dcglW) && v.posNum(d.dcglEmc) && v.str(d.unitLabel)
    && v.nonNegNum(d.surveyUnitArea_ft2)
    && v.nonNegInt(d.totalMeasurements) && v.nonNegInt(d.hotspotMeasurements)
    && v.nonNegInt(d.emcExceedances)
    && v.nonNegNum(d.weightedAvg) && v.nonNegNum(d.fracOfDcglW)
    // MARSSIM §8.5: Area Factor ≥ 1 ⇒ DCGL_EMC ≥ DCGL_W.
    && d.dcglEmc + 1e-9 >= d.dcglW
    && d.hotspotMeasurements <= d.totalMeasurements
    && d.emcExceedances     <= d.totalMeasurements);
}

// ─── Air Sample (kojie_bridge_air_sample) ────────────────────────────────────
// 10 CFR 20.1703: PF ≥ 1. Identity dacHrsWithPF = totalDacHrs / PF (writer
// rounds to .toFixed(4) → 1e-3 tolerance).
export interface AirSampleBridge {
  sampleId: string; building: string; location: string; workActivity: string;
  totalDacHrs: number; dacHrsWithPF: number;
  sampleHours: number; cedeEstimate_mrem: number;
  alphaAirConc_uCi_mL: number; betaAirConc_uCi_mL: number;
  pf: number;
  _ts: number;
}
export function readAirSampleBridge(): AirSampleBridge | null {
  return loadValidated<AirSampleBridge>("kojie_bridge_air_sample", (d) =>
    v.str(d.sampleId) && v.str(d.building) && v.str(d.location) && v.str(d.workActivity)
    && v.nonNegNum(d.totalDacHrs) && v.nonNegNum(d.dacHrsWithPF) && v.posNum(d.sampleHours)
    && v.nonNegNum(d.cedeEstimate_mrem)
    && v.nonNegNum(d.alphaAirConc_uCi_mL) && v.nonNegNum(d.betaAirConc_uCi_mL)
    && v.finiteNum(d.pf) && d.pf >= 1
    && approxEq(d.dacHrsWithPF, d.totalDacHrs / d.pf, 1e-3, 1e-3));
}

// ─── ALARA (kojie_bridge_alara) ──────────────────────────────────────────────
// 10 CFR 20.1201/1301/1208 limits enforced here only for shape; writer
// computes against its own LIMITS table. Top-location dose ≤ annual total.
export interface AlaraBridge {
  totalMremYr: number;
  personType: string;
  pctOfLimit: number;
  locationCount: number;
  topLocationName: string;
  topLocationMremYr: number;
  _ts: number;
}
export function readAlaraBridge(): AlaraBridge | null {
  return loadValidated<AlaraBridge>("kojie_bridge_alara", (d) =>
    v.nonNegNum(d.totalMremYr) && v.str(d.personType)
    && v.nonNegNum(d.pctOfLimit) && v.nonNegInt(d.locationCount)
    && v.str(d.topLocationName) && v.nonNegNum(d.topLocationMremYr)
    && d.topLocationMremYr <= d.totalMremYr + 1e-6);
}

// ─── Waste Manifest (kojie_bridge_waste_manifest) ────────────────────────────
// 10 CFR 61.55 manifest integrity: count match, every isotope deeply valid.
export interface WasteManifestIsotopeEntry { symbol: string; conc_Ci_m3: number; material: string }
export interface WasteManifestBridge {
  containerId: string;
  classification: string;
  sumFracA: number; sumFracC: number;
  isotopes: WasteManifestIsotopeEntry[];
  totalIsotopes: number;
  _ts: number;
}
export function readWasteManifestBridge(): WasteManifestBridge | null {
  return loadValidated<WasteManifestBridge>("kojie_bridge_waste_manifest", (d) =>
    v.str(d.containerId) && v.nonEmptyStr(d.classification)
    && v.nonNegNum(d.sumFracA) && v.nonNegNum(d.sumFracC)
    && Array.isArray(d.isotopes) && v.nonNegInt(d.totalIsotopes)
    && d.totalIsotopes === d.isotopes.length
    && d.isotopes.every(i =>
      i && typeof i === "object"
      && v.nonEmptyStr(i.symbol) && v.nonNegNum(i.conc_Ci_m3) && v.str(i.material)));
}

// ─── Hanger Schedule (kojie_bridge_hanger_schedule) ──────────────────────────
// All physical dimensions must be > 0; numHangers ≥ 1. Rod utilization is
// allowed > 100% intentionally — over-stressed rods are a real diagnostic
// the writer surfaces and we should not silently reject them.
export interface HangerScheduleBridge {
  pipeNps: number; schedule: string;
  runLengthFt: number; numHangers: number;
  actualSpacingFt: number; perHangerLoadLb: number;
  rodSize: string; rodCapLb: number; rodUtilPct: number;
  anchorSize?: string | null;
  seismicBracingRequired: boolean;
  _ts: number;
}
export function readHangerScheduleBridge(): HangerScheduleBridge | null {
  return loadValidated<HangerScheduleBridge>("kojie_bridge_hanger_schedule", (d) =>
    v.posNum(d.pipeNps) && v.nonEmptyStr(d.schedule)
    && v.posNum(d.runLengthFt) && v.posInt(d.numHangers)
    && v.posNum(d.actualSpacingFt) && v.nonNegNum(d.perHangerLoadLb)
    && v.nonEmptyStr(d.rodSize) && v.posNum(d.rodCapLb) && v.nonNegNum(d.rodUtilPct)
    && (d.anchorSize === undefined || d.anchorSize === null || typeof d.anchorSize === "string")
    && v.bool(d.seismicBracingRequired));
}
