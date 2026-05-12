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

// ─── ISO 14971 Risk Matrix (kojie_bridge_iso14971) ───────────────────────────
// Mirror of the writer-side bridgeIso14971 in calcDataBridge.ts. Region must
// agree with the writer's classify() invariants — see the writer for the
// full lookup. score === severity * probability is enforced.
export type Iso14971Region = "acceptable" | "alarp" | "intolerable";
export interface Iso14971Bridge {
  severity:    number;
  probability: number;
  region:      Iso14971Region;
  score:       number;
  _ts: number;
}
export function readIso14971Bridge(): Iso14971Bridge | null {
  return loadValidated<Iso14971Bridge>("kojie_bridge_iso14971", (d) =>
    v.posInt(d.severity) && d.severity >= 1 && d.severity <= 5
    && v.posInt(d.probability) && d.probability >= 1 && d.probability <= 5
    && (d.region === "acceptable" || d.region === "alarp" || d.region === "intolerable")
    && v.posInt(d.score) && d.score === d.severity * d.probability
    && (() => {
      const intolerable = (d.severity === 5 && d.probability >= 3)
                       || (d.severity === 4 && d.probability >= 4)
                       || d.score >= 15;
      const alarp       = !intolerable && d.score >= 6;
      return d.region === (intolerable ? "intolerable" : alarp ? "alarp" : "acceptable");
    })());
}

// ─── 21 CFR Part 11 Assessor (kojie_bridge_cfr_part11) ───────────────────────
// Mirror of writer-side bridgeCfrPart11. Verdict ⇔ inspectionReady identity
// and bucket arithmetic (applicable = met+partial+notMet, total = applicable+na)
// are enforced — corrupt arithmetic cannot leak into the compliance dashboard.
export type Part11Verdict = "Inspection-Ready" | "Material Gaps" | "Significant Risk";
export interface Part11FailedControl {
  id:       string;
  cfr:      string;
  category: string;
  status:   "partial" | "not-met";
}
export interface CfrPart11Bridge {
  totalControls:    number;
  applicableCount:  number;
  metCount:         number;
  partialCount:     number;
  notMetCount:      number;
  naCount:          number;
  weightedScorePct: number;
  verdict:          Part11Verdict;
  inspectionReady:  boolean;
  failedControls:   Part11FailedControl[];
  _ts: number;
}
const PART11_VERDICTS_R: readonly Part11Verdict[] = ["Inspection-Ready", "Material Gaps", "Significant Risk"];
export function readCfrPart11Bridge(): CfrPart11Bridge | null {
  return loadValidated<CfrPart11Bridge>("kojie_bridge_cfr_part11", (d) =>
    v.nonNegInt(d.totalControls) && d.totalControls > 0
    && v.nonNegInt(d.applicableCount) && v.nonNegInt(d.metCount)
    && v.nonNegInt(d.partialCount) && v.nonNegInt(d.notMetCount) && v.nonNegInt(d.naCount)
    && v.nonNegInt(d.weightedScorePct) && d.weightedScorePct <= 100
    && PART11_VERDICTS_R.includes(d.verdict)
    && v.bool(d.inspectionReady)
    && Array.isArray(d.failedControls)
    && d.applicableCount === d.metCount + d.partialCount + d.notMetCount
    && d.totalControls   === d.applicableCount + d.naCount
    && d.inspectionReady === (d.verdict === "Inspection-Ready")
    && d.failedControls.length === d.partialCount + d.notMetCount
    && d.failedControls.every((c) =>
      c && typeof c === "object"
      && v.nonEmptyStr(c.id) && v.nonEmptyStr(c.cfr) && v.nonEmptyStr(c.category)
      && (c.status === "partial" || c.status === "not-met")));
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

// ─── Active Bridges introspection (R11) ──────────────────────────────────────
// Registry of every kojie → guardian forward bridge. Drives the Active
// Bridges rollup card on Program Dashboard. Each validator mirrors the
// writer-side invariant set in kojie-tools/src/lib/calcDataBridge.ts so a
// payload only reports "valid" when it would actually survive a typed read.
//
// For bridges Guardian QS does not yet consume into a typed shape (DCGL,
// Smear*, SampleSize, FaultCurrent, Mda, ScanMdc, Nuclide, NdaIsotopes, Dac,
// DecayStorage) the validator is inlined directly from the kojie writer.
// When a future consumer needs typed access it should add a `readXBridge`
// using `loadValidated()` and the SAME validator extracted from this list.
//
// The introspection uses three statuses:
//   • valid           — payload present and passes every invariant
//   • empty           — key never written or expired (24h TTL)
//   • corrupt-cleared — payload present but failed invariant; entry removed

export type BridgeStatus = "valid" | "empty" | "corrupt-cleared";

export interface BridgeIntrospection {
  key:    string;
  label:  string;
  source: string;
  target: string;
  status: BridgeStatus;
  ts:     number | null;
  ageMs:  number | null;
}

interface BridgeRegistryEntry {
  key:    string;
  label:  string;
  source: string;
  target: string;
  /** Predicate over parsed JSON payload (with _ts already shape-checked). */
  validator: (d: any) => boolean;
}

const isStrOrNull = (x: unknown) => x === null || typeof x === "string";

const BRIDGE_REGISTRY: BridgeRegistryEntry[] = [
  // ── EVM ────────────────────────────────────────────────────────────────────
  { key: "kojie_bridge_evm", label: "EVM Snapshot",
    source: "Kojie · EVM Calculator", target: "Guardian · Program Dashboard / EVM Panel",
    validator: (d) =>
      v.nonNegNum(d.bac) && v.nonNegNum(d.pv) && v.nonNegNum(d.ev) && v.nonNegNum(d.ac)
      && v.nonNegNum(d.spi) && v.nonNegNum(d.cpi)
      && v.finiteNum(d.eac) && v.finiteNum(d.etc) && v.finiteNum(d.vac) && v.finiteNum(d.tcpi)
      && v.finiteNum(d.sv) && v.finiteNum(d.cv) && v.nonNegNum(d.pctComplete)
      && (d.periods === undefined || v.nonNegInt(d.periods)) },
  // ── Compliance ─────────────────────────────────────────────────────────────
  { key: "kojie_bridge_compliance", label: "Compliance Checks",
    source: "Kojie · Compliance Checker", target: "Guardian · Risk + Program Dashboard",
    validator: (d) =>
      v.nonNegInt(d.totalChecks) && v.nonNegInt(d.passCount) && v.nonNegInt(d.failCount)
      && Array.isArray(d.failedChecks)
      && d.passCount + d.failCount === d.totalChecks
      && d.failedChecks.length === d.failCount
      && d.failedChecks.every((f: any) =>
        f && typeof f === "object"
        && v.str(f.checkId) && v.str(f.label) && v.str(f.standard) && v.str(f.citation)) },
  // ── Arc Flash ──────────────────────────────────────────────────────────────
  { key: "kojie_bridge_arc_flash", label: "Arc-Flash Result",
    source: "Kojie · Arc-Flash Calculator", target: "Guardian · Risk + Supply Chain (PPE)",
    validator: (d) =>
      v.nonNegNum(d.incidentEnergy_cal) && v.str(d.ppeCat) && v.str(d.ppeLabel)
      && v.nonNegNum(d.afbM) && v.posNum(d.voltage_kV) && v.str(d.cfgKey) },
  // ── MTBF ───────────────────────────────────────────────────────────────────
  { key: "kojie_bridge_mtbf", label: "MTBF / Reliability",
    source: "Kojie · MTBF Calculator", target: "Guardian · Risk + Program Dashboard",
    validator: (d) =>
      v.percent(d.availability_pct) && v.posNum(d.mtbf_hr)
      && v.nonNegNum(d.mttr_hr) && v.nonNegNum(d.failureRate) },
  // ── SLA ────────────────────────────────────────────────────────────────────
  { key: "kojie_bridge_sla", label: "SLA Uptime Benchmark",
    source: "Kojie · SLA Calculator", target: "Guardian · Program Dashboard",
    validator: (d) =>
      v.percent(d.slaPercent) && v.nonNegNum(d.downtimeYearMin) && v.nonNegNum(d.downtimeMonthMin)
      && d.downtimeYearMin + 1e-6 >= d.downtimeMonthMin },
  // ── Motors ─────────────────────────────────────────────────────────────────
  { key: "kojie_bridge_motors", label: "Motor & Drive Fleet",
    source: "Kojie · Motor Fleet Tracker", target: "Guardian · Program Dashboard",
    validator: (d) =>
      v.nonNegInt(d.totalMotors) && v.nonNegInt(d.running) && v.nonNegInt(d.down)
      && v.nonNegInt(d.standby) && v.nonNegInt(d.vfdCount)
      && v.nonNegInt(d.pmDueSoon) && v.nonNegInt(d.pmOverdue)
      && d.running   <= d.totalMotors && d.down      <= d.totalMotors
      && d.standby   <= d.totalMotors && d.vfdCount  <= d.totalMotors
      && d.pmDueSoon <= d.totalMotors && d.pmOverdue <= d.totalMotors
      && d.running + d.down + d.standby <= d.totalMotors },
  // ── Dose Rate ──────────────────────────────────────────────────────────────
  { key: "kojie_bridge_dose_rate", label: "Dose Rate / Stay Time",
    source: "Kojie · Dose Rate Calculator", target: "Guardian · ALARA",
    validator: (d) =>
      v.str(d.locationName) && v.nonNegNum(d.doseRateMremHr)
      && v.nonNegNum(d.stayTimeMin) && v.nonNegNum(d.doseMrem) },
  // ── Hotspot ────────────────────────────────────────────────────────────────
  { key: "kojie_bridge_hotspot", label: "Hotspot / EMC",
    source: "Kojie · Hotspot Evaluator", target: "Guardian · ALARA",
    validator: (d) =>
      v.str(d.surveyUnitName) && v.nonEmptyStr(d.status)
      && v.posNum(d.dcglW) && v.posNum(d.dcglEmc) && v.str(d.unitLabel)
      && v.nonNegNum(d.surveyUnitArea_ft2)
      && v.nonNegInt(d.totalMeasurements) && v.nonNegInt(d.hotspotMeasurements)
      && v.nonNegInt(d.emcExceedances)
      && v.nonNegNum(d.weightedAvg) && v.nonNegNum(d.fracOfDcglW)
      && d.dcglEmc + 1e-9 >= d.dcglW
      && d.hotspotMeasurements <= d.totalMeasurements
      && d.emcExceedances     <= d.totalMeasurements },
  // ── Air Sample ─────────────────────────────────────────────────────────────
  { key: "kojie_bridge_air_sample", label: "Air Sample / CEDE",
    source: "Kojie · Air Sample Calculator", target: "Guardian · ALARA",
    validator: (d) =>
      v.str(d.sampleId) && v.str(d.building) && v.str(d.location) && v.str(d.workActivity)
      && v.nonNegNum(d.totalDacHrs) && v.nonNegNum(d.dacHrsWithPF) && v.posNum(d.sampleHours)
      && v.nonNegNum(d.cedeEstimate_mrem)
      && v.nonNegNum(d.alphaAirConc_uCi_mL) && v.nonNegNum(d.betaAirConc_uCi_mL)
      && v.finiteNum(d.pf) && d.pf >= 1
      && approxEq(d.dacHrsWithPF, d.totalDacHrs / d.pf, 1e-3, 1e-3) },
  // ── ALARA ──────────────────────────────────────────────────────────────────
  { key: "kojie_bridge_alara", label: "ALARA Annual Dose",
    source: "Kojie · ALARA Calculator", target: "Guardian · ALARA",
    validator: (d) =>
      v.nonNegNum(d.totalMremYr) && v.str(d.personType)
      && v.nonNegNum(d.pctOfLimit) && v.nonNegInt(d.locationCount)
      && v.str(d.topLocationName) && v.nonNegNum(d.topLocationMremYr)
      && d.topLocationMremYr <= d.totalMremYr + 1e-6 },
  // ── Waste Manifest ─────────────────────────────────────────────────────────
  { key: "kojie_bridge_waste_manifest", label: "LLRW Manifest (10 CFR 61.55)",
    source: "Kojie · Waste Class Calculator", target: "Guardian · Waste Manifest Panel",
    validator: (d) =>
      v.str(d.containerId) && v.nonEmptyStr(d.classification)
      && v.nonNegNum(d.sumFracA) && v.nonNegNum(d.sumFracC)
      && Array.isArray(d.isotopes) && v.nonNegInt(d.totalIsotopes)
      && d.totalIsotopes === d.isotopes.length
      && d.isotopes.every((i: any) =>
        i && typeof i === "object"
        && v.nonEmptyStr(i.symbol) && v.nonNegNum(i.conc_Ci_m3) && v.str(i.material)) },
  // ── Hanger Schedule ────────────────────────────────────────────────────────
  { key: "kojie_bridge_hanger_schedule", label: "Lead-on-Pipe Hangers",
    source: "Kojie · Hanger Schedule Calculator", target: "Guardian · Hanger Schedule Panel",
    validator: (d) =>
      v.posNum(d.pipeNps) && v.nonEmptyStr(d.schedule)
      && v.posNum(d.runLengthFt) && v.posInt(d.numHangers)
      && v.posNum(d.actualSpacingFt) && v.nonNegNum(d.perHangerLoadLb)
      && v.nonEmptyStr(d.rodSize) && v.posNum(d.rodCapLb) && v.nonNegNum(d.rodUtilPct)
      && (d.anchorSize === undefined || d.anchorSize === null || typeof d.anchorSize === "string")
      && v.bool(d.seismicBracingRequired) },
  // ── DCGL (Kojie internal) ──────────────────────────────────────────────────
  { key: "kojie_bridge_dcgl", label: "DCGL_W (release criterion)",
    source: "Kojie · DCGL Calculator", target: "Kojie internal · all release calcs",
    validator: (d) => v.nonEmptyStr(d.isotope) && v.posNum(d.dcglW) && v.str(d.unit) },
  // ── Smear (Kojie internal) ─────────────────────────────────────────────────
  { key: "kojie_bridge_smear", label: "Smear Result",
    source: "Kojie · Smear Analysis", target: "Kojie · Smear Converter",
    validator: (d) =>
      v.nonEmptyStr(d.nuclide) && v.nonNegNum(d.ciM3) && v.nonNegNum(d.uciG) && v.str(d.material) },
  // ── Smear Input (Kojie internal) ───────────────────────────────────────────
  { key: "kojie_bridge_smear_input", label: "Smear Input Pre-fill",
    source: "Kojie · Smear Analysis", target: "Kojie · Smear Converter",
    validator: (d) => v.nonNegNum(d.dpmPer100) && v.str(d.groupId) && v.str(d.groupLabel) },
  // ── Sample Size (MARSSIM §5.5.2.5) ─────────────────────────────────────────
  { key: "kojie_bridge_sample_size", label: "MARSSIM Sample Size n_min",
    source: "Kojie · Sample Size Calculator", target: "Kojie internal · MARSSIM survey design",
    validator: (d) => v.posInt(d.nmin) && v.str(d.isotope) && v.posNum(d.dcglW) },
  // ── Fault Current ──────────────────────────────────────────────────────────
  { key: "kojie_bridge_fault_current", label: "Fault Current Isc",
    source: "Kojie · Fault Current Calculator", target: "Kojie · Arc-Flash + Cable",
    validator: (d) =>
      v.posNum(d.Isc_kA) && v.posNum(d.voltage_V)
      && (d.phase === "3ph" || d.phase === "1ph")
      && (d.Isc_panel_kA === null || d.Isc_panel_kA === undefined
          || (typeof d.Isc_panel_kA === "number" && Number.isFinite(d.Isc_panel_kA) && d.Isc_panel_kA > 0)) },
  // ── MDA / Lc (Currie 1968) ─────────────────────────────────────────────────
  { key: "kojie_bridge_mda", label: "MDA / Lc",
    source: "Kojie · MDA Calculator", target: "Kojie · Smear / Scan MDC",
    validator: (d) =>
      v.posNum(d.mdaDpm) && v.posNum(d.lcDpm)
      && typeof d.efficiency === "number" && Number.isFinite(d.efficiency) && d.efficiency > 0 && d.efficiency <= 1
      && typeof d.yieldFraction === "number" && Number.isFinite(d.yieldFraction) && d.yieldFraction > 0 && d.yieldFraction <= 1 },
  // ── Scan MDC (MARSSIM §6.7.2 — ratio = 2·MDC/DCGL_W) ───────────────────────
  { key: "kojie_bridge_scan_mdc", label: "Scan MDC (survey adequacy)",
    source: "Kojie · Scan MDC Calculator", target: "Kojie · MARSSIM Survey Design",
    validator: (d) =>
      v.posNum(d.mdc_dpm100) && v.posNum(d.lc_dpm100) && v.posNum(d.dcglW)
      && v.bool(d.surveyAdequate) && v.str(d.probeLabel) && v.posNum(d.ratio)
      && (d.surveyAdequate === (d.ratio <= 1))
      && approxEq(d.ratio, (2 * d.mdc_dpm100) / d.dcglW, 1e-6, 1e-6) },
  // ── Active Nuclide context ─────────────────────────────────────────────────
  { key: "kojie_bridge_nuclide", label: "Active Nuclide Context",
    source: "Kojie · multiple writers", target: "Kojie internal · cross-calc context",
    validator: (d) =>
      v.nonEmptyStr(d.isotope) && v.nonEmptyStr(d.source)
      && (d.dcglW === undefined || d.dcglW === null
          || (typeof d.dcglW === "number" && Number.isFinite(d.dcglW) && d.dcglW > 0))
      && (d.dcglUnit === undefined || v.str(d.dcglUnit)) },
  // ── NDA Isotopes → Waste Class ─────────────────────────────────────────────
  { key: "kojie_bridge_nda_isotopes", label: "NDA Isotope Inventory",
    source: "Kojie · NDA Report", target: "Kojie · Waste Class",
    validator: (d) =>
      v.str(d.containerId) && v.posNum(d.containerVolM3)
      && Array.isArray(d.isotopes)
      && v.nonEmptyStr(d.wasteClass)
      && v.nonNegNum(d.sumFracA) && v.nonNegNum(d.sumFracC)
      && (d.sha === undefined || v.str(d.sha))
      && d.isotopes.every((i: any) =>
        i && typeof i === "object"
        && v.nonEmptyStr(i.symbol) && v.nonNegNum(i.concCiM3) && v.nonNegNum(i.activityCi)) },
  // ── DAC → Air Sample (10 CFR 20 App B) ─────────────────────────────────────
  { key: "kojie_bridge_dac", label: "DAC (10 CFR 20 App B)",
    source: "Kojie · DAC Calculator", target: "Kojie · Air Sample Calculator",
    validator: (d) =>
      (d.alphaDac_uCi_mL === null || d.alphaDac_uCi_mL === undefined
       || (typeof d.alphaDac_uCi_mL === "number" && Number.isFinite(d.alphaDac_uCi_mL) && d.alphaDac_uCi_mL > 0))
      && (d.betaDac_uCi_mL === null || d.betaDac_uCi_mL === undefined
          || (typeof d.betaDac_uCi_mL === "number" && Number.isFinite(d.betaDac_uCi_mL) && d.betaDac_uCi_mL > 0))
      && isStrOrNull(d.alphaIsotope) && isStrOrNull(d.alphaIsotopeName)
      && isStrOrNull(d.betaIsotope)  && isStrOrNull(d.betaIsotopeName)
      && v.str(d.facility) && v.str(d.location)
      && (d.inputMode === "field" || d.inputMode === "analytical")
      && (d.alphaDac_uCi_mL !== null || d.betaDac_uCi_mL !== null) },
  // ── Decay Storage → Waste Class ────────────────────────────────────────────
  { key: "kojie_bridge_decay_storage", label: "Decay Storage Projection",
    source: "Kojie · Decay Storage Calculator", target: "Kojie · Waste Class",
    validator: (d) =>
      v.nonEmptyStr(d.nuclide) && v.posNum(d.initialConc_Ci_m3)
      && v.nonEmptyStr(d.currentClass) && v.posNum(d.halfLifeYr)
      && v.posNum(d.classA_limit_Ci_m3) && v.nonNegNum(d.decayConc_Ci_m3)
      && (d.timeToClassA_yr === null || v.nonNegNum(d.timeToClassA_yr))
      && (d.volume_ft3 === null || d.volume_ft3 === undefined
          || (typeof d.volume_ft3 === "number" && Number.isFinite(d.volume_ft3) && d.volume_ft3 > 0))
      && d.source === "decay-storage"
      && d.decayConc_Ci_m3 <= d.initialConc_Ci_m3 * (1 + 1e-9) },
  // ── AutoSpec → Guardian: SIL PFD (IEC 61511 / ISA-84) ──────────────────────
  // RRF may be `null` when the writer normalises +Infinity for stable JSON.
  // dc_pct ≤ 99 per IEC 61511 (100% DC is not credible without proof).
  { key: "autospec_bridge_sil_pfd", label: "SIL PFD / RRF",
    source: "AutoSpec · SIL PFD Calculator", target: "Guardian · Risk Register",
    validator: (d) =>
      v.posNum(d.pfdTotal) && v.str(d.silAchieved)
      && (d.rrf === null || v.posNum(d.rrf))
      && v.posNum(d.mttfD_yr) && v.str(d.arch)
      && v.nonNegNum(d.dc_pct) && d.dc_pct <= 99
      && v.nonNegInt(d.componentCount) && d.componentCount > 0 },
  // ── Kojie · ISO 14971 Risk Matrix → Guardian Risk Register ────────────────
  { key: "kojie_bridge_iso14971", label: "ISO 14971 Risk Matrix",
    source: "Kojie · ISO 14971 Risk Matrix", target: "Guardian · Risk Register",
    validator: (d) =>
      v.posInt(d.severity) && d.severity >= 1 && d.severity <= 5
      && v.posInt(d.probability) && d.probability >= 1 && d.probability <= 5
      && (d.region === "acceptable" || d.region === "alarp" || d.region === "intolerable")
      && v.posInt(d.score) && d.score === d.severity * d.probability
      && (() => {
        const intolerable = (d.severity === 5 && d.probability >= 3)
                         || (d.severity === 4 && d.probability >= 4)
                         || d.score >= 15;
        const alarp       = !intolerable && d.score >= 6;
        return d.region === (intolerable ? "intolerable" : alarp ? "alarp" : "acceptable");
      })() },
  // ── Kojie · FDA Pathway Selector → Kojie · Part 11 Assessor (intra-Kojie) ─
  // Surfaced in the rollup so users see all biomed bridges at a glance, even
  // though the consumer is currently another Kojie page (mirrors how the
  // DCGL/Smear/Sample-Size intra-Kojie bridges appear in the same registry).
  { key: "kojie_bridge_fda_pathway", label: "FDA Submission Pathway",
    source: "Kojie · FDA Pathway Selector", target: "Kojie · 21 CFR Part 11 Assessor",
    validator: (d) =>
      ["Class I Exempt", "510(k)", "De Novo", "PMA", "Pre-Submission Recommended"].includes(d.pathway)
      && (d.deviceClass === "I" || d.deviceClass === "II" || d.deviceClass === "III")
      && (d.predicate === "yes" || d.predicate === "no" || d.predicate === "unsure")
      && v.bool(d.novel) && v.bool(d.lifeSupport) && v.bool(d.exempt)
      && (d.pathway !== "Class I Exempt" || (d.deviceClass === "I" && d.exempt))
      && (d.pathway !== "PMA" || d.deviceClass === "III") },
  // ── Kojie · 21 CFR Part 11 Assessor → Guardian Compliance Dashboard ───────
  { key: "kojie_bridge_cfr_part11", label: "21 CFR Part 11 Inspection Readiness",
    source: "Kojie · 21 CFR Part 11 Assessor", target: "Guardian · Compliance Dashboard",
    validator: (d) =>
      v.nonNegInt(d.totalControls) && d.totalControls > 0
      && v.nonNegInt(d.applicableCount) && v.nonNegInt(d.metCount)
      && v.nonNegInt(d.partialCount) && v.nonNegInt(d.notMetCount) && v.nonNegInt(d.naCount)
      && v.nonNegInt(d.weightedScorePct) && d.weightedScorePct <= 100
      && ["Inspection-Ready", "Material Gaps", "Significant Risk"].includes(d.verdict)
      && v.bool(d.inspectionReady)
      && Array.isArray(d.failedControls)
      && d.applicableCount === d.metCount + d.partialCount + d.notMetCount
      && d.totalControls   === d.applicableCount + d.naCount
      && d.inspectionReady === (d.verdict === "Inspection-Ready")
      && d.failedControls.length === d.partialCount + d.notMetCount
      && d.failedControls.every((c: any) =>
        c && typeof c === "object"
        && v.nonEmptyStr(c.id) && v.nonEmptyStr(c.cfr) && v.nonEmptyStr(c.category)
        && (c.status === "partial" || c.status === "not-met")) },
  // ── AutoSpec → Guardian: PSM Applicability (29 CFR 1910.119 / 40 CFR 68) ──
  // psmTriggered ⇔ triggeredChems.length > 0; rmpTriggered ⇒ psmTriggered.
  { key: "autospec_bridge_psm_applicability", label: "PSM / RMP Applicability",
    source: "AutoSpec · PSM Applicability Checker", target: "Guardian · Compliance Dashboard",
    validator: (d) =>
      v.str(d.facilityName)
      && v.bool(d.psmTriggered) && v.bool(d.rmpTriggered)
      && Array.isArray(d.triggeredChems) && v.nonNegInt(d.totalChemicals)
      && d.triggeredChems.length <= d.totalChemicals
      && d.triggeredChems.every((c: unknown) => typeof c === "string" && c.length > 0)
      && (d.psmTriggered === (d.triggeredChems.length > 0))
      && (!d.rmpTriggered || d.psmTriggered) },
];

/**
 * Walk every registered bridge, peek at its raw localStorage entry, and
 * classify it as valid / empty / corrupt-cleared. Corrupt entries are
 * removed (same self-healing policy used by typed readers). Pure read for
 * UI rollups; no consumer state is mutated except the storage cleanup.
 */
export function introspectBridges(): BridgeIntrospection[] {
  const now = Date.now();
  return BRIDGE_REGISTRY.map((entry) => {
    const meta = { key: entry.key, label: entry.label, source: entry.source, target: entry.target };
    let raw: string | null = null;
    try { raw = localStorage.getItem(entry.key); } catch { /* SSR / disabled storage */ }
    if (!raw) return { ...meta, status: "empty",  ts: null, ageMs: null };
    let parsed: any;
    try { parsed = JSON.parse(raw); }
    catch {
      try { localStorage.removeItem(entry.key); } catch {}
      return { ...meta, status: "corrupt-cleared", ts: null, ageMs: null };
    }
    const ts = (parsed && typeof parsed._ts === "number" && Number.isFinite(parsed._ts))
      ? parsed._ts : null;
    if (ts === null) {
      try { localStorage.removeItem(entry.key); } catch {}
      return { ...meta, status: "corrupt-cleared", ts: null, ageMs: null };
    }
    if (now - ts > TTL_MS) {
      try { localStorage.removeItem(entry.key); } catch {}
      // Expired payloads aren't "wrong", they're just stale — surface as
      // empty so the dashboard doesn't cry wolf when the bridge is healthy.
      return { ...meta, status: "empty", ts: null, ageMs: null };
    }
    if (!entry.validator(parsed)) {
      try { localStorage.removeItem(entry.key); } catch {}
      return { ...meta, status: "corrupt-cleared", ts: null, ageMs: null };
    }
    return { ...meta, status: "valid", ts, ageMs: now - ts };
  });
}

/** Total count of registered bridges — useful for "X / 24" headers. */
export const BRIDGE_REGISTRY_COUNT = BRIDGE_REGISTRY.length;
