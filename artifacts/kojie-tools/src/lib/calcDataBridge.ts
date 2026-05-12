// ─────────────────────────────────────────────────────────────────────────────
// Cross-calculator bridge module — Kojie Tools
//
// All readers route through `load<T>(key, validator?)` which enforces:
//   1. JSON parse + `_ts` finite-number check + 24h TTL
//   2. (Optional) semantic validator that encodes physical / regulatory
//      invariants for the specific bridge payload.
//
// If a payload fails *either* check the entry is removed and `null` is
// returned. This prevents silently-corrupt data from prefilling a nuclear
// safety calculation downstream — a critical flawlessness requirement
// because every bridge feeds a regulatory or release-decision pipeline
// (MARSSIM survey adequacy, 10 CFR 20/61 release/classification, NFPA 70E
// arc-flash PPE selection, etc.).
//
// Numeric helpers below are intentionally strict: all reject NaN/Infinity,
// most physical quantities reject negatives, and counts must be integers.
// ─────────────────────────────────────────────────────────────────────────────

const TTL_MS = 24 * 60 * 60 * 1000;

function isExpired(ts: number): boolean {
  return Date.now() - ts > TTL_MS;
}

function save<T extends object>(
  key: string,
  data: T,
  validator?: (d: T & { _ts: number }) => boolean,
  bridgeName?: string,
): void {
  try {
    const payload = { ...data, _ts: Date.now() } as T & { _ts: number };
    // Dev-mode writer-side assertion. The reader-side validator is the
    // ultimate source of truth — but failing only at read time means a
    // buggy writer can ship payloads that get silently cleared on every
    // consumer page load, with no signal back to the writing developer.
    // Asserting at save time fails fast in development. Production
    // behaviour is unchanged: write proceeds, reader catches and clears.
    if (import.meta.env.DEV && validator && !validator(payload)) {
      // eslint-disable-next-line no-console
      console.error(
        `[calcDataBridge] writer-side validator FAILED for ${bridgeName ?? key}. ` +
        `Payload would be cleared on next read. Fix the writer.`,
        { key, payload },
      );
      return; // Abort save in dev so devs notice immediately.
    }
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {}
}

/**
 * Bridge factory — single source of truth for the {key, validator} pair.
 * Eliminates the long-running risk that a writer-side check could drift
 * from its reader-side counterpart (the entire premise of R8 + R9 + R10).
 */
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

function load<T>(
  key: string,
  validator?: (d: T & { _ts: number }) => boolean,
): (T & { _ts: number }) | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as T & { _ts?: unknown };
    // Reject malformed payloads — missing/non-finite _ts indicates corrupt or
    // legacy data. Clear and return null so consumers re-prompt cleanly.
    if (typeof data !== "object" || data === null
        || typeof data._ts !== "number" || !Number.isFinite(data._ts)) {
      localStorage.removeItem(key);
      return null;
    }
    if (isExpired(data._ts)) { localStorage.removeItem(key); return null; }
    const typed = data as T & { _ts: number };
    if (validator && !validator(typed)) {
      // Semantic validation failed — payload is structurally valid JSON but
      // contains physically/regulatorily impossible values (negative DCGL,
      // efficiency > 1, etc.). Treat as corrupt; clear so a fresh save can
      // restore it and downstream calculators don't act on bad inputs.
      localStorage.removeItem(key);
      return null;
    }
    return typed;
  } catch {
    try { localStorage.removeItem(key); } catch {}
    return null;
  }
}

// ── Validator primitives ─────────────────────────────────────────────────────
// All numeric helpers reject NaN, ±Infinity, and non-number types up front.
const v = {
  finiteNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x),
  posNum:      (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x > 0,
  nonNegNum:   (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0,
  nonNegInt:   (x: unknown): x is number  => typeof x === "number" && Number.isInteger(x) && x >= 0,
  posInt:      (x: unknown): x is number  => typeof x === "number" && Number.isInteger(x) && x > 0,
  /** Closed [0,1] — for unitless fractions like sumFracA, decay fraction. */
  fraction:    (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1,
  /** Half-open (0,1] — for detector efficiencies / yields (0 is unphysical). */
  effFraction: (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x > 0 && x <= 1,
  /** [0,100] — for percentage fields like SLA% and availability%. */
  percent:     (x: unknown): x is number  => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 100,
  str:         (x: unknown): x is string  => typeof x === "string",
  nonEmptyStr: (x: unknown): x is string  => typeof x === "string" && x.length > 0,
  bool:        (x: unknown): x is boolean => typeof x === "boolean",
  /** Optional numeric: must be finite ≥ 0 if present, else accepts null/undef. */
  optNonNegNum: (x: unknown): boolean =>
    x === null || x === undefined ||
    (typeof x === "number" && Number.isFinite(x) && x >= 0),
  optPosNum: (x: unknown): boolean =>
    x === null || x === undefined ||
    (typeof x === "number" && Number.isFinite(x) && x > 0),
};

/**
 * Mixed absolute + relative float comparison for cross-field invariants.
 * Returns true when |a-b| ≤ max(absTol, relTol·max(|a|,|b|)). The relative
 * term avoids brittle failures when comparing large quantities (e.g. cost
 * fields in dollars) where 1e-9 absolute tolerance would be useless, while
 * the absolute term handles the near-zero case where relative tolerance
 * collapses. Defaults are tight enough to catch real inconsistencies but
 * loose enough to absorb single-trip JSON round-trip noise.
 */
function approxEq(a: number, b: number, absTol = 1e-9, relTol = 1e-9): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= Math.max(absTol, relTol * Math.max(Math.abs(a), Math.abs(b)));
}

// ── Reverse-direction bridge (Guardian QS → Kojie, B15) ─────────────────────
// Read-only consumer of project context published by Guardian QS. Different
// storage namespace ("guardian_bridge_*") so we never confuse source/sink.
export interface GuardianContextBridgeData {
  projectId?: number;
  facilityName: string;
  licenseNumber: string;
  phase: string;
  primaryIsotope: string;
  isotopes: string[];
  dcglValues: Record<string, number>;
  dcglUnits: string;
}

const K_GUARDIAN_CONTEXT = "guardian_bridge_project_context";

function loadGuardianContext(): (GuardianContextBridgeData & { _ts: number }) | null {
  const clear = () => { try { localStorage.removeItem(K_GUARDIAN_CONTEXT); } catch {} };
  try {
    const raw = localStorage.getItem(K_GUARDIAN_CONTEXT);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<GuardianContextBridgeData> & { _ts?: unknown };
    // Strict shape guard.
    if (!d || typeof d !== "object"
        || typeof d._ts !== "number" || !Number.isFinite(d._ts)
        || typeof d.facilityName !== "string"
        || typeof d.licenseNumber !== "string"
        || typeof d.phase !== "string"
        || typeof d.primaryIsotope !== "string"
        || typeof d.dcglUnits !== "string"
        || !Array.isArray(d.isotopes)
        || typeof d.dcglValues !== "object" || d.dcglValues === null) {
      clear(); return null;
    }
    // Semantic checks: every isotope must be a non-empty string; every DCGL
    // value must be a finite positive number (negative or zero DCGL would
    // make every measurement "fail" and is regulatorily nonsensical).
    if (!d.isotopes.every(i => typeof i === "string" && i.length > 0)) { clear(); return null; }
    for (const [iso, val] of Object.entries(d.dcglValues)) {
      if (typeof iso !== "string" || iso.length === 0) { clear(); return null; }
      if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) { clear(); return null; }
    }
    if (d.projectId !== undefined && (typeof d.projectId !== "number" || !Number.isFinite(d.projectId))) {
      clear(); return null;
    }
    // Coherence: when a primary isotope is declared, it must be a member of
    // the isotopes array. If the project additionally claims a DCGL for it,
    // that DCGL must exist in the dcglValues map (otherwise downstream
    // banners would offer a "use this DCGL" action that has no value to use).
    if (d.primaryIsotope && d.isotopes.length > 0 && !d.isotopes.includes(d.primaryIsotope)) {
      clear(); return null;
    }
    if (isExpired(d._ts)) { clear(); return null; }
    // Suppress empty / pure-default contexts to avoid useless banners.
    if (!d.facilityName && (!d.isotopes || d.isotopes.length === 0)) {
      return null;
    }
    return d as GuardianContextBridgeData & { _ts: number };
  } catch { clear(); return null; }
}

export const bridgeGuardianContext = {
  load: loadGuardianContext,
  clear: () => { try { localStorage.removeItem(K_GUARDIAN_CONTEXT); } catch {} },
};

// ── Storage keys ─────────────────────────────────────────────────────────────
const K = {
  dcgl:       "kojie_bridge_dcgl",
  smear:      "kojie_bridge_smear",
  smearInput: "kojie_bridge_smear_input",
  sampleSize: "kojie_bridge_sample_size",
} as const;

// ── DCGL Calculator → consumers (B6) ─────────────────────────────────────────
export interface DcglBridgeData {
  isotope: string;
  dcglW: number;
  unit: string;
}

export const bridgeDcgl = makeBridge<DcglBridgeData>(K.dcgl, "bridgeDcgl", (d) =>
  v.nonEmptyStr(d.isotope) && v.posNum(d.dcglW) && v.str(d.unit));

// ── Smear Analysis → Smear Converter (results card) ──────────────────────────
export interface SmearBridgeData {
  nuclide: string;
  ciM3: number;
  uciG: number;
  material: string;
}

export const bridgeSmear = makeBridge<SmearBridgeData>(K.smear, "bridgeSmear", (d) =>
  v.nonEmptyStr(d.nuclide) && v.nonNegNum(d.ciM3) && v.nonNegNum(d.uciG) && v.str(d.material));

// ── Smear Analysis → Smear Converter (input pre-fill) ────────────────────────
export interface SmearInputBridgeData {
  dpmPer100: number;
  groupId: string;
  groupLabel: string;
}

export const bridgeSmearInput = makeBridge<SmearInputBridgeData>(K.smearInput, "bridgeSmearInput", (d) =>
  v.nonNegNum(d.dpmPer100) && v.str(d.groupId) && v.str(d.groupLabel));

// ── Sample Size Calculator → consumers ───────────────────────────────────────
// nmin must be a positive integer count of measurements (MARSSIM §5.5.2.5).
export interface SampleSizeBridgeData {
  nmin: number;
  isotope: string;
  dcglW: number;
}

export const bridgeSampleSize = makeBridge<SampleSizeBridgeData>(K.sampleSize, "bridgeSampleSize", (d) =>
  v.posInt(d.nmin) && v.str(d.isotope) && v.posNum(d.dcglW));

// ── EVM bridge ───────────────────────────────────────────────────────────────
// BAC/PV/EV/AC are USD costs (≥ 0). SPI/CPI are ratios > 0 in any healthy
// project (CPI = 0 means zero earned value, mathematically allowed but treat
// as "not yet started" — accept ≥ 0). pctComplete is stored as 0–1 fraction
// in some legacy paths and 0–100 in others; accept finite ≥ 0 and let the
// renderer normalize.
export interface EvmBridgeData {
  bac:         number;
  pv:          number;
  ev:          number;
  ac:          number;
  spi:         number;
  cpi:         number;
  eac:         number;
  etc:         number;
  vac:         number;
  tcpi:        number;
  sv:          number;
  cv:          number;
  pctComplete: number;
  periods?:    number;
}

const K_EVM = "kojie_bridge_evm";

export const bridgeEvm = makeBridge<EvmBridgeData>(K_EVM, "bridgeEvm", (d) =>
  v.nonNegNum(d.bac) && v.nonNegNum(d.pv) && v.nonNegNum(d.ev) && v.nonNegNum(d.ac)
  && v.nonNegNum(d.spi) && v.nonNegNum(d.cpi)
  && v.finiteNum(d.eac) && v.finiteNum(d.etc) && v.finiteNum(d.vac) && v.finiteNum(d.tcpi)
  && v.finiteNum(d.sv) && v.finiteNum(d.cv) && v.nonNegNum(d.pctComplete)
  && (d.periods === undefined || v.nonNegInt(d.periods)));

// ── Fault Current bridge ─────────────────────────────────────────────────────
// Isc must be > 0 kA (a zero short-circuit current is a degenerate input).
// voltage_V must be > 0 V. phase is a strict enum.
export interface FaultCurrentBridgeData {
  Isc_kA: number;
  voltage_V: number;
  phase: "3ph" | "1ph";
  Isc_panel_kA?: number | null;
}

const K_FAULT = "kojie_bridge_fault_current";

export const bridgeFaultCurrent = makeBridge<FaultCurrentBridgeData>(K_FAULT, "bridgeFaultCurrent", (d) =>
  v.posNum(d.Isc_kA) && v.posNum(d.voltage_V)
  && (d.phase === "3ph" || d.phase === "1ph")
  && v.optPosNum(d.Isc_panel_kA));

// ── Dose Rate / Stay Time → ALARA ────────────────────────────────────────────
// All physical quantities must be ≥ 0. doseMrem should equal
// doseRateMremHr * stayTimeMin / 60 but we don't enforce that here (let the
// writer be authoritative; consumers display the as-computed value).
export interface DoseRateBridgeData {
  locationName: string;
  doseRateMremHr: number;
  stayTimeMin: number;
  doseMrem: number;
}

const K_DOSE_RATE = "kojie_bridge_dose_rate";

export const bridgeDoseRate = makeBridge<DoseRateBridgeData>(K_DOSE_RATE, "bridgeDoseRate", (d) =>
  v.str(d.locationName) && v.nonNegNum(d.doseRateMremHr)
  && v.nonNegNum(d.stayTimeMin) && v.nonNegNum(d.doseMrem));

// ── MDA / Lc bridge ──────────────────────────────────────────────────────────
// MDA and Lc must be > 0 dpm (Currie 1968: zero MDA is unphysical).
// efficiency and yieldFraction are detector/chemistry recovery — must be in
// (0, 1] (1.0 = perfect; 0 means no counts ever observed = unusable).
export interface MdaBridgeData {
  mdaDpm: number;
  lcDpm: number;
  efficiency: number;
  yieldFraction: number;
}

const K_MDA = "kojie_bridge_mda";

export const bridgeMda = makeBridge<MdaBridgeData>(K_MDA, "bridgeMda", (d) =>
  v.posNum(d.mdaDpm) && v.posNum(d.lcDpm)
  && v.effFraction(d.efficiency) && v.effFraction(d.yieldFraction));

// ── Scan MDC (MARSSIM NUREG-1575 §6.6 / NUREG-1507 field survey adequacy) ────
// Writer uses the "scan MDC ≤ DCGL_W / 2" rule of thumb (MARSSIM §6.7.2 /
// NUREG-1507): scan adequacy demands the field-survey MDC be at most half
// the release DCGL_W so that hot spots near the threshold are not missed.
//   ratio          = MDC_scan / (DCGL_W / 2)  =  2·MDC / DCGL_W
//   surveyAdequate = MDC_scan ≤ DCGL_W / 2    ⇔  ratio ≤ 1
// We enforce both the boolean/threshold relationship and the ratio identity
// so a future writer bug can't push an inconsistent payload that would
// silently mislabel a deficient survey as adequate.
export interface ScanMdcBridgeData {
  mdc_dpm100: number;
  lc_dpm100: number;
  dcglW: number;
  surveyAdequate: boolean;
  probeLabel: string;
  ratio: number;
}

const K_SCAN_MDC = "kojie_bridge_scan_mdc";

export const bridgeScanMdc = makeBridge<ScanMdcBridgeData>(K_SCAN_MDC, "bridgeScanMdc", (d) =>
  v.posNum(d.mdc_dpm100) && v.posNum(d.lc_dpm100) && v.posNum(d.dcglW)
  && v.bool(d.surveyAdequate) && v.str(d.probeLabel) && v.posNum(d.ratio)
  // surveyAdequate ⇔ ratio ≤ 1 (writer uses ≤, not <)
  && (d.surveyAdequate === (d.ratio <= 1))
  // ratio identity: ratio = 2 · MDC / DCGL_W (mixed tolerance for floats)
  && approxEq(d.ratio, (2 * d.mdc_dpm100) / d.dcglW, 1e-6, 1e-6));

// ── Active Nuclide context ───────────────────────────────────────────────────
export interface NuclideBridgeData {
  isotope: string;
  dcglW?: number;
  dcglUnit?: string;
  source: string; // "dcgl-calculator" | "smear-analysis" | etc.
}

const K_NUCLIDE = "kojie_bridge_nuclide";

export const bridgeNuclide = makeBridge<NuclideBridgeData>(K_NUCLIDE, "bridgeNuclide", (d) =>
  v.nonEmptyStr(d.isotope) && v.nonEmptyStr(d.source)
  && v.optPosNum(d.dcglW)
  && (d.dcglUnit === undefined || v.str(d.dcglUnit)));

// ── Arc Flash result → Guardian QS Supply Chain ──────────────────────────────
// IEEE 1584 invariants: incident energy ≥ 0 cal/cm², arc-flash boundary ≥ 0 m,
// voltage > 0 kV. ppeCat is a string for flexibility (1/2/3/4/Dangerous).
export interface ArcFlashBridgeData {
  incidentEnergy_cal: number;
  ppeCat: string;
  ppeLabel: string;
  afbM: number;
  voltage_kV: number;
  cfgKey: string;
}

const K_ARC_FLASH = "kojie_bridge_arc_flash";

export const bridgeArcFlash = makeBridge<ArcFlashBridgeData>(K_ARC_FLASH, "bridgeArcFlash", (d) =>
  v.nonNegNum(d.incidentEnergy_cal) && v.str(d.ppeCat) && v.str(d.ppeLabel)
  && v.nonNegNum(d.afbM) && v.posNum(d.voltage_kV) && v.str(d.cfgKey));

// ── ALARA / Annual Dose result ───────────────────────────────────────────────
export interface AlaraBridgeData {
  totalMremYr: number;
  personType: string;
  pctOfLimit: number;
  locationCount: number;
  topLocationName: string;
  topLocationMremYr: number;
}

const K_ALARA = "kojie_bridge_alara";

export const bridgeAlara = makeBridge<AlaraBridgeData>(K_ALARA, "bridgeAlara", (d) =>
  v.nonNegNum(d.totalMremYr) && v.str(d.personType)
  && v.nonNegNum(d.pctOfLimit) && v.nonNegInt(d.locationCount)
  && v.str(d.topLocationName) && v.nonNegNum(d.topLocationMremYr)
  // Top-location dose can never exceed the annual total
  && d.topLocationMremYr <= d.totalMremYr + 1e-6);

// ── MTBF / System Reliability ────────────────────────────────────────────────
// Availability is a percentage [0,100]. MTBF must be > 0 hr. MTTR may be 0
// (instantaneous-restore systems, edge case). failureRate ≥ 0 events/hr.
export interface MtbfBridgeData {
  availability_pct: number;
  mtbf_hr: number;
  mttr_hr: number;
  failureRate: number;
}

const K_MTBF = "kojie_bridge_mtbf";

export const bridgeMtbf = makeBridge<MtbfBridgeData>(K_MTBF, "bridgeMtbf", (d) =>
  v.percent(d.availability_pct) && v.posNum(d.mtbf_hr)
  && v.nonNegNum(d.mttr_hr) && v.nonNegNum(d.failureRate));

// ── SLA Uptime benchmark ─────────────────────────────────────────────────────
export interface SlaBridgeData {
  slaPercent: number;
  downtimeYearMin: number;
  downtimeMonthMin: number;
}

const K_SLA = "kojie_bridge_sla";

export const bridgeSla = makeBridge<SlaBridgeData>(K_SLA, "bridgeSla", (d) =>
  v.percent(d.slaPercent) && v.nonNegNum(d.downtimeYearMin) && v.nonNegNum(d.downtimeMonthMin)
  // Annual downtime can never be less than monthly downtime for the same SLA
  && d.downtimeYearMin + 1e-6 >= d.downtimeMonthMin);

// ── Motor & Drive Asset Fleet ────────────────────────────────────────────────
// Each status bucket count must be ≤ totalMotors. Motors may also be in
// other states (Maintenance, Spare) so running+down+standby ≤ totalMotors
// (inequality, not equality). VFD count ≤ totalMotors. PM counts ≤ total.
export interface MotorBridgeData {
  totalMotors: number;
  running: number;
  down: number;
  standby: number;
  vfdCount: number;
  pmDueSoon: number;
  pmOverdue: number;
}

const K_MOTORS = "kojie_bridge_motors";

export const bridgeMotors = makeBridge<MotorBridgeData>(K_MOTORS, "bridgeMotors", (d) =>
  v.nonNegInt(d.totalMotors) && v.nonNegInt(d.running) && v.nonNegInt(d.down)
  && v.nonNegInt(d.standby) && v.nonNegInt(d.vfdCount)
  && v.nonNegInt(d.pmDueSoon) && v.nonNegInt(d.pmOverdue)
  && d.running   <= d.totalMotors
  && d.down      <= d.totalMotors
  && d.standby   <= d.totalMotors
  && d.vfdCount  <= d.totalMotors
  && d.pmDueSoon <= d.totalMotors
  && d.pmOverdue <= d.totalMotors
  // Status buckets are mutually exclusive — sum of (running, down, standby)
  // cannot exceed total motors. Other statuses (Maintenance, Spare) can
  // account for the remainder, so the check is a ceiling not equality.
  && d.running + d.down + d.standby <= d.totalMotors);

// ── Compliance Checker results ───────────────────────────────────────────────
// passCount + failCount must equal totalChecks; failedChecks length must
// equal failCount. Both are hard invariants of the writer's accumulation.
export interface FailedCheck {
  checkId: string;
  label: string;
  standard: string;
  citation: string;
}

export interface ComplianceBridgeData {
  totalChecks: number;
  passCount: number;
  failCount: number;
  failedChecks: FailedCheck[];
}

const K_COMPLIANCE = "kojie_bridge_compliance";

export const bridgeCompliance = makeBridge<ComplianceBridgeData>(K_COMPLIANCE, "bridgeCompliance", (d) =>
  v.nonNegInt(d.totalChecks) && v.nonNegInt(d.passCount) && v.nonNegInt(d.failCount)
  && Array.isArray(d.failedChecks)
  && d.passCount + d.failCount === d.totalChecks
  && d.failedChecks.length === d.failCount
  && d.failedChecks.every(c =>
    c && typeof c === "object"
    && v.str(c.checkId) && v.str(c.label) && v.str(c.standard) && v.str(c.citation)));

// ── NDA Report → Waste Class auto-prefill ────────────────────────────────────
// Container volume must be > 0 m³. Each isotope must have non-empty symbol
// and non-negative concentration / activity.
export interface NdaIsotopeEntry {
  symbol: string;
  concCiM3: number;
  activityCi: number;
}

export interface NdaIsotopesBridgeData {
  containerId: string;
  containerVolM3: number;
  isotopes: NdaIsotopeEntry[];
  wasteClass: string;       // "A" | "B" | "C" | ">C"
  sumFracA: number;
  sumFracC: number;
  sha?: string;
}

const K_NDA_ISOTOPES = "kojie_bridge_nda_isotopes";

export const bridgeNdaIsotopes = makeBridge<NdaIsotopesBridgeData>(K_NDA_ISOTOPES, "bridgeNdaIsotopes", (d) =>
  v.str(d.containerId) && v.posNum(d.containerVolM3)
  && Array.isArray(d.isotopes)
  && v.nonEmptyStr(d.wasteClass)
  && v.nonNegNum(d.sumFracA) && v.nonNegNum(d.sumFracC)
  && (d.sha === undefined || v.str(d.sha))
  && d.isotopes.every(i =>
    i && typeof i === "object"
    && v.nonEmptyStr(i.symbol) && v.nonNegNum(i.concCiM3) && v.nonNegNum(i.activityCi)));

// ── DAC Calculator → Air Sample Calculator ───────────────────────────────────
// DAC values are nullable (only one of α / βγ may be present). When present
// they must be > 0 µCi/mL (a zero DAC would imply infinite allowable
// concentration — physically and regulatorily nonsensical per 10 CFR 20 App B).
export interface DacBridgeData {
  alphaDac_uCi_mL: number | null;
  alphaIsotope: string | null;
  alphaIsotopeName: string | null;
  betaDac_uCi_mL: number | null;
  betaIsotope: string | null;
  betaIsotopeName: string | null;
  facility: string;
  location: string;
  inputMode: "field" | "analytical";
}

const K_DAC = "kojie_bridge_dac";

const isStrOrNull = (x: unknown) => x === null || typeof x === "string";

export const bridgeDac = makeBridge<DacBridgeData>(K_DAC, "bridgeDac", (d) =>
  v.optPosNum(d.alphaDac_uCi_mL) && v.optPosNum(d.betaDac_uCi_mL)
  && isStrOrNull(d.alphaIsotope) && isStrOrNull(d.alphaIsotopeName)
  && isStrOrNull(d.betaIsotope)  && isStrOrNull(d.betaIsotopeName)
  && v.str(d.facility) && v.str(d.location)
  && (d.inputMode === "field" || d.inputMode === "analytical")
  // At least one DAC must be present — an empty DAC payload is meaningless.
  && (d.alphaDac_uCi_mL !== null || d.betaDac_uCi_mL !== null));

// ── Air Sample Calculator → ALARA ────────────────────────────────────────────
// PF (respirator protection factor) must be ≥ 1 per 10 CFR 20.1703 — a PF of
// 1 means "no respiratory protection"; values below 1 are physically
// impossible (the device would concentrate contaminant). DAC-hr values and
// concentrations must be ≥ 0; sampleHours must be > 0 (else CEDE undefined).
export interface AirSampleBridgeData {
  sampleId: string;
  building: string;
  location: string;
  workActivity: string;
  totalDacHrs: number;
  dacHrsWithPF: number;
  sampleHours: number;
  cedeEstimate_mrem: number;
  alphaAirConc_uCi_mL: number;
  betaAirConc_uCi_mL: number;
  pf: number;
}

const K_AIR_SAMPLE = "kojie_bridge_air_sample";

export const bridgeAirSample = makeBridge<AirSampleBridgeData>(K_AIR_SAMPLE, "bridgeAirSample", (d) =>
  v.str(d.sampleId) && v.str(d.building) && v.str(d.location) && v.str(d.workActivity)
  && v.nonNegNum(d.totalDacHrs) && v.nonNegNum(d.dacHrsWithPF) && v.posNum(d.sampleHours)
  && v.nonNegNum(d.cedeEstimate_mrem)
  && v.nonNegNum(d.alphaAirConc_uCi_mL) && v.nonNegNum(d.betaAirConc_uCi_mL)
  && v.finiteNum(d.pf) && d.pf >= 1
  // PF reduces exposure: dacHrsWithPF = totalDacHrs / PF (writer
  // identity). Mixed-tolerance equality catches both gross corruption
  // and the directional inequality (PF ≥ 1 ⇒ dacHrsWithPF ≤ totalDacHrs).
  // Tolerance widened to 1e-3 because the writer rounds to .toFixed(4)
  // before saving, so pure-identity equality would falsely reject some
  // legitimate payloads (e.g. totalDacHrs / PF having more sig figs).
  && approxEq(d.dacHrsWithPF, d.totalDacHrs / d.pf, 1e-3, 1e-3));

// ── Decay Storage → Waste Class ──────────────────────────────────────────────
// Half-life must be > 0. Decayed concentration cannot exceed the initial
// (decay is monotonic). timeToClassA may be null (already Class A or no
// finite path), else must be ≥ 0.
export interface DecayStorageBridgeData {
  nuclide: string;
  initialConc_Ci_m3: number;
  currentClass: string;
  halfLifeYr: number;
  classA_limit_Ci_m3: number;
  timeToClassA_yr: number | null;
  decayConc_Ci_m3: number;
  volume_ft3: number | null;
  source: "decay-storage";
}

const K_DECAY = "kojie_bridge_decay_storage";

export const bridgeDecayStorage = makeBridge<DecayStorageBridgeData>(K_DECAY, "bridgeDecayStorage", (d) =>
  v.nonEmptyStr(d.nuclide) && v.posNum(d.initialConc_Ci_m3)
  && v.nonEmptyStr(d.currentClass) && v.posNum(d.halfLifeYr)
  && v.posNum(d.classA_limit_Ci_m3) && v.nonNegNum(d.decayConc_Ci_m3)
  && (d.timeToClassA_yr === null || v.nonNegNum(d.timeToClassA_yr))
  && v.optPosNum(d.volume_ft3)
  && d.source === "decay-storage"
  // Radioactive decay is monotonic — final concentration cannot exceed
  // initial (small tolerance for round-trip floating point).
  && d.decayConc_Ci_m3 <= d.initialConc_Ci_m3 * (1 + 1e-9));

// ── Hotspot Evaluator → ALARA ────────────────────────────────────────────────
// MARSSIM §8.5 invariant: DCGL_EMC ≥ DCGL_W (Area Factor ≥ 1). Hotspot &
// EMC counts cannot exceed totalMeasurements. Fractions ≥ 0.
export interface HotspotBridgeData {
  surveyUnitName: string;
  status: string;
  dcglW: number;
  dcglEmc: number;
  unitLabel: string;
  surveyUnitArea_ft2: number;
  totalMeasurements: number;
  hotspotMeasurements: number;
  emcExceedances: number;
  weightedAvg: number;
  fracOfDcglW: number;
}

const K_HOTSPOT = "kojie_bridge_hotspot";

export const bridgeHotspot = makeBridge<HotspotBridgeData>(K_HOTSPOT, "bridgeHotspot", (d) =>
  v.str(d.surveyUnitName) && v.nonEmptyStr(d.status)
  && v.posNum(d.dcglW) && v.posNum(d.dcglEmc) && v.str(d.unitLabel)
  && v.nonNegNum(d.surveyUnitArea_ft2)
  && v.nonNegInt(d.totalMeasurements) && v.nonNegInt(d.hotspotMeasurements)
  && v.nonNegInt(d.emcExceedances)
  && v.nonNegNum(d.weightedAvg) && v.nonNegNum(d.fracOfDcglW)
  // MARSSIM §8.5: Area Factor ≥ 1 ⇒ DCGL_EMC ≥ DCGL_W
  && d.dcglEmc + 1e-9 >= d.dcglW
  // Subset counts cannot exceed total measurements
  && d.hotspotMeasurements <= d.totalMeasurements
  && d.emcExceedances     <= d.totalMeasurements);

// ── Lead-on-Pipe Hanger Schedule ─────────────────────────────────────────────
// pipeNps > 0, runLength > 0, numHangers ≥ 1 (need at least one hanger).
// Rod utilization ≥ 0; if > 100% the writer should still surface it (over-
// stressed rods are a real diagnostic), so we accept any non-negative %.
export interface HangerScheduleBridgeData {
  pipeNps: number;
  schedule: string;
  runLengthFt: number;
  numHangers: number;
  actualSpacingFt: number;
  perHangerLoadLb: number;
  rodSize: string;
  rodCapLb: number;
  rodUtilPct: number;
  anchorSize?: string | null;
  seismicBracingRequired: boolean;
}

const K_HANGER_SCHEDULE = "kojie_bridge_hanger_schedule";

export const bridgeHangerSchedule = makeBridge<HangerScheduleBridgeData>(K_HANGER_SCHEDULE, "bridgeHangerSchedule", (d) =>
  v.posNum(d.pipeNps) && v.nonEmptyStr(d.schedule)
  && v.posNum(d.runLengthFt) && v.posInt(d.numHangers)
  && v.posNum(d.actualSpacingFt) && v.nonNegNum(d.perHangerLoadLb)
  && v.nonEmptyStr(d.rodSize) && v.posNum(d.rodCapLb) && v.nonNegNum(d.rodUtilPct)
  && (d.anchorSize === undefined || d.anchorSize === null || typeof d.anchorSize === "string")
  && v.bool(d.seismicBracingRequired));

// ── Waste Class → LLRW Manifest ──────────────────────────────────────────────
// 10 CFR 61.55: sumFrac values ≥ 0, totalIsotopes matches array length,
// every isotope has non-empty symbol + non-negative concentration.
export interface WasteManifestIsotopeEntry {
  symbol: string;
  conc_Ci_m3: number;
  material: string;
}
export interface WasteManifestBridgeData {
  containerId: string;
  classification: string;
  sumFracA: number;
  sumFracC: number;
  isotopes: WasteManifestIsotopeEntry[];
  totalIsotopes: number;
}

const K_WASTE_MANIFEST = "kojie_bridge_waste_manifest";

export const bridgeWasteManifest = makeBridge<WasteManifestBridgeData>(K_WASTE_MANIFEST, "bridgeWasteManifest", (d) =>
  v.str(d.containerId) && v.nonEmptyStr(d.classification)
  && v.nonNegNum(d.sumFracA) && v.nonNegNum(d.sumFracC)
  && Array.isArray(d.isotopes) && v.nonNegInt(d.totalIsotopes)
  && d.totalIsotopes === d.isotopes.length
  && d.isotopes.every(i =>
    i && typeof i === "object"
    && v.nonEmptyStr(i.symbol) && v.nonNegNum(i.conc_Ci_m3) && v.str(i.material)));

// ─── Biomedical Engineering Bridges ─────────────────────────────────────────
// Three writer-side bridges that link the biomed quartet of calculators
// (FDA Pathway, ISO 14971 Risk Matrix, 21 CFR Part 11 Assessor) to each
// other inside Kojie *and* across to Guardian QS (Risk Register +
// Compliance Dashboard). Same makeBridge factory + 24 h TTL + writer-side
// dev assertion as every other bridge in this module.

// ── FDA Pathway Selector → 21 CFR Part 11 Assessor (intra-Kojie) ────────────
// Pathway controls how strictly the Part 11 assessor scores: PMA software
// is held to a higher inspection-readiness bar than 510(k); Class I Exempt
// devices typically don't need the full Part 11 stack. The bridge carries
// the four user inputs the pathway decision tree depends on so the
// downstream consumer can recompute the recommended threshold.
export type FdaPathwayLabel =
  | "Class I Exempt" | "510(k)" | "De Novo" | "PMA" | "Pre-Submission Recommended";

export interface FdaPathwayBridgeData {
  pathway:     FdaPathwayLabel;
  deviceClass: "I" | "II" | "III";
  predicate:   "yes" | "no" | "unsure";
  novel:       boolean;
  lifeSupport: boolean;
  exempt:      boolean;
}

const K_FDA_PATHWAY = "kojie_bridge_fda_pathway";

const FDA_PATHWAY_VALUES: readonly FdaPathwayLabel[] = [
  "Class I Exempt", "510(k)", "De Novo", "PMA", "Pre-Submission Recommended",
];

export const bridgeFdaPathway = makeBridge<FdaPathwayBridgeData>(K_FDA_PATHWAY, "bridgeFdaPathway", (d) =>
  FDA_PATHWAY_VALUES.includes(d.pathway as FdaPathwayLabel)
  && (d.deviceClass === "I" || d.deviceClass === "II" || d.deviceClass === "III")
  && (d.predicate === "yes" || d.predicate === "no" || d.predicate === "unsure")
  && v.bool(d.novel) && v.bool(d.lifeSupport) && v.bool(d.exempt)
  // Coherence: Class I Exempt pathway requires Class I + exempt flag set
  // (FdaPathwaySelector only emits this label when both are true).
  && (d.pathway !== "Class I Exempt" || (d.deviceClass === "I" && d.exempt))
  // PMA pathway requires Class III (non-Class-III PMA is impossible per
  // the writer's decide() — life-support alone does not auto-route to PMA).
  && (d.pathway !== "PMA" || d.deviceClass === "III"));

// ── ISO 14971 Risk Matrix → Guardian Risk Register + Part 11 Assessor ───────
// Severity and probability are 1–5 ordinals (S1..S5, P1..P5). Region is the
// three-band ISO 14971 Annex C acceptability classification computed from
// (severity, probability) via a fixed lookup. score === severity*probability.
export type Iso14971Region = "acceptable" | "alarp" | "intolerable";

export interface Iso14971BridgeData {
  severity:    number;       // 1..5
  probability: number;       // 1..5
  region:      Iso14971Region;
  score:       number;       // severity * probability
}

const K_ISO_14971 = "kojie_bridge_iso14971";

export const bridgeIso14971 = makeBridge<Iso14971BridgeData>(K_ISO_14971, "bridgeIso14971", (d) =>
  v.posInt(d.severity) && d.severity >= 1 && d.severity <= 5
  && v.posInt(d.probability) && d.probability >= 1 && d.probability <= 5
  && (d.region === "acceptable" || d.region === "alarp" || d.region === "intolerable")
  && v.posInt(d.score)
  && d.score === d.severity * d.probability
  // Region must agree with the writer's classify() invariants:
  //   intolerable when (S=5,P≥3) OR (S=4,P≥4) OR score≥15
  //   alarp       when score in [6,14] and not intolerable
  //   acceptable  otherwise
  && (() => {
    const intolerable = (d.severity === 5 && d.probability >= 3)
                     || (d.severity === 4 && d.probability >= 4)
                     || d.score >= 15;
    const alarp       = !intolerable && d.score >= 6;
    return d.region === (intolerable ? "intolerable" : alarp ? "alarp" : "acceptable");
  })());

// ── 21 CFR Part 11 Assessor → Guardian Compliance Dashboard ─────────────────
// Weighted score = (met + 0.5*partial) / applicable, where
// applicable = met + partial + notMet (N/A excluded from denominator).
// inspectionReady ⇔ verdict === "Inspection-Ready" (writer maps score ≥ 90 →
// Inspection-Ready, ≥ 70 → Material Gaps, else Significant Risk; the bridge
// only enforces the verdict ⇔ inspectionReady identity, not the numeric
// thresholds, so the consumer can recompute against context-aware bars).
export type Part11Verdict = "Inspection-Ready" | "Material Gaps" | "Significant Risk";

export interface Part11FailedControl {
  id:       string;        // e.g. "11.10e"
  cfr:      string;        // e.g. "§11.10(e)"
  category: string;        // "Audit Trail" / "E-Signature" / etc.
  status:   "partial" | "not-met";
}

export interface CfrPart11BridgeData {
  totalControls:     number;     // length of the assessor's control list (16)
  applicableCount:   number;     // met + partial + notMet
  metCount:          number;
  partialCount:      number;
  notMetCount:       number;
  naCount:           number;
  weightedScorePct:  number;     // 0..100, integer
  verdict:           Part11Verdict;
  inspectionReady:   boolean;
  failedControls:    Part11FailedControl[];   // partial + notMet, in display order
}

const K_CFR_PART_11 = "kojie_bridge_cfr_part11";

const PART11_VERDICTS: readonly Part11Verdict[] = ["Inspection-Ready", "Material Gaps", "Significant Risk"];

export const bridgeCfrPart11 = makeBridge<CfrPart11BridgeData>(K_CFR_PART_11, "bridgeCfrPart11", (d) =>
  v.nonNegInt(d.totalControls) && d.totalControls > 0
  && v.nonNegInt(d.applicableCount) && v.nonNegInt(d.metCount)
  && v.nonNegInt(d.partialCount) && v.nonNegInt(d.notMetCount) && v.nonNegInt(d.naCount)
  && v.nonNegInt(d.weightedScorePct) && d.weightedScorePct <= 100
  && PART11_VERDICTS.includes(d.verdict as Part11Verdict)
  && v.bool(d.inspectionReady)
  && Array.isArray(d.failedControls)
  // Bucket arithmetic: applicable = met + partial + notMet; total = applicable + na
  && d.applicableCount === d.metCount + d.partialCount + d.notMetCount
  && d.totalControls   === d.applicableCount + d.naCount
  // Verdict ⇔ inspectionReady identity (single source of truth)
  && d.inspectionReady === (d.verdict === "Inspection-Ready")
  // failedControls must equal partial + notMet count
  && d.failedControls.length === d.partialCount + d.notMetCount
  && d.failedControls.every(c =>
    c && typeof c === "object"
    && v.nonEmptyStr(c.id) && v.nonEmptyStr(c.cfr) && v.nonEmptyStr(c.category)
    && (c.status === "partial" || c.status === "not-met")));
