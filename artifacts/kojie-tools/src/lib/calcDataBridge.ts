const TTL_MS = 24 * 60 * 60 * 1000;

function isExpired(ts: number): boolean {
  return Date.now() - ts > TTL_MS;
}

function save<T extends object>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ...data, _ts: Date.now() }));
  } catch {}
}

function load<T>(key: string): (T & { _ts: number }) | null {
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
    return data as T & { _ts: number };
  } catch {
    try { localStorage.removeItem(key); } catch {}
    return null;
  }
}

export interface DcglBridgeData {
  isotope: string;
  dcglW: number;
  unit: string;
}

export interface SmearBridgeData {
  nuclide: string;
  ciM3: number;
  uciG: number;
  material: string;
}

export interface SmearInputBridgeData {
  dpmPer100: number;
  groupId: string;
  groupLabel: string;
}

export interface SampleSizeBridgeData {
  nmin: number;
  isotope: string;
  dcglW: number;
}

const K = {
  dcgl: "kojie_bridge_dcgl",
  smear: "kojie_bridge_smear",
  smearInput: "kojie_bridge_smear_input",
  sampleSize: "kojie_bridge_sample_size",
} as const;

export const bridgeDcgl = {
  save: (data: DcglBridgeData) => save(K.dcgl, data),
  load: () => load<DcglBridgeData>(K.dcgl),
  clear: () => { try { localStorage.removeItem(K.dcgl); } catch {} },
};

export const bridgeSmear = {
  save: (data: SmearBridgeData) => save(K.smear, data),
  load: () => load<SmearBridgeData>(K.smear),
  clear: () => { try { localStorage.removeItem(K.smear); } catch {} },
};

export const bridgeSmearInput = {
  save: (data: SmearInputBridgeData) => save(K.smearInput, data),
  load: () => load<SmearInputBridgeData>(K.smearInput),
  clear: () => { try { localStorage.removeItem(K.smearInput); } catch {} },
};

export const bridgeSampleSize = {
  save: (data: SampleSizeBridgeData) => save(K.sampleSize, data),
  load: () => load<SampleSizeBridgeData>(K.sampleSize),
  clear: () => { try { localStorage.removeItem(K.sampleSize); } catch {} },
};

export interface EvmBridgeData {
  // Inputs
  bac:         number;
  pv:          number;
  ev:          number;
  ac:          number;
  // Derived metrics
  spi:         number;
  cpi:         number;
  eac:         number;
  etc:         number;
  vac:         number;
  tcpi:        number;
  sv:          number;
  cv:          number;
  pctComplete: number;
  // Legacy / optional
  periods?:    number;
}

const K_EVM = "kojie_bridge_evm";

export const bridgeEvm = {
  save: (data: EvmBridgeData) => save(K_EVM, data),
  load: () => load<EvmBridgeData>(K_EVM),
  clear: () => { try { localStorage.removeItem(K_EVM); } catch {} },
};

export interface FaultCurrentBridgeData {
  Isc_kA: number;
  voltage_V: number;
  phase: "3ph" | "1ph";
  Isc_panel_kA?: number | null;
}

const K_FAULT = "kojie_bridge_fault_current";

export const bridgeFaultCurrent = {
  save: (data: FaultCurrentBridgeData) => save(K_FAULT, data),
  load: () => load<FaultCurrentBridgeData>(K_FAULT),
  clear: () => { try { localStorage.removeItem(K_FAULT); } catch {} },
};

export interface DoseRateBridgeData {
  locationName: string;
  doseRateMremHr: number;
  stayTimeMin: number;
  doseMrem: number;
}

const K_DOSE_RATE = "kojie_bridge_dose_rate";

export const bridgeDoseRate = {
  save: (data: DoseRateBridgeData) => save(K_DOSE_RATE, data),
  load: () => load<DoseRateBridgeData>(K_DOSE_RATE),
  clear: () => { try { localStorage.removeItem(K_DOSE_RATE); } catch {} },
};

export interface MdaBridgeData {
  mdaDpm: number;
  lcDpm: number;
  efficiency: number;
  yieldFraction: number;
}

const K_MDA = "kojie_bridge_mda";

export const bridgeMda = {
  save: (data: MdaBridgeData) => save(K_MDA, data),
  load: () => load<MdaBridgeData>(K_MDA),
  clear: () => { try { localStorage.removeItem(K_MDA); } catch {} },
};

// ── Scan MDC (MARSSIM NUREG-1575 §6.6 field survey adequacy) ─────────────────
// Written by: MDA Calculator (Scan MDC tab)
// Read by:    Sample Size Calculator (MARSSIM adequacy confirmation banner)
export interface ScanMdcBridgeData {
  mdc_dpm100: number;
  lc_dpm100: number;
  dcglW: number;
  surveyAdequate: boolean;
  probeLabel: string;
  ratio: number;
}

const K_SCAN_MDC = "kojie_bridge_scan_mdc";

export const bridgeScanMdc = {
  save: (data: ScanMdcBridgeData) => save(K_SCAN_MDC, data),
  load: () => load<ScanMdcBridgeData>(K_SCAN_MDC),
  clear: () => { try { localStorage.removeItem(K_SCAN_MDC); } catch {} },
};

// ── Active Nuclide context (propagates isotope across all calculators) ────────
// Written by: DCGL Calculator, Smear Analysis Calculator
// Read by:    MDA, Sample Size, WRS, Sign Test, Waste Class, Guardian QS
export interface NuclideBridgeData {
  isotope: string;
  dcglW?: number;
  dcglUnit?: string;
  source: string; // "dcgl-calculator" | "smear-analysis" | etc.
}

const K_NUCLIDE = "kojie_bridge_nuclide";

export const bridgeNuclide = {
  save: (data: NuclideBridgeData) => save(K_NUCLIDE, data),
  load: () => load<NuclideBridgeData>(K_NUCLIDE),
  clear: () => { try { localStorage.removeItem(K_NUCLIDE); } catch {} },
};

// ── Arc Flash result (civil/electrical → Guardian QS Supply Chain bridge) ─────
// Written by: Arc Flash Calculator (ArcFlashCalculator.tsx) on every compute
// Read by:    Guardian QS Supply Chain Intelligence → Action Items tab
//             Shows a "Create PPE Procurement Action Item" banner when PPE Cat ≥ 2
export interface ArcFlashBridgeData {
  incidentEnergy_cal: number;
  ppeCat: string;
  ppeLabel: string;
  afbM: number;
  voltage_kV: number;
  cfgKey: string;
}

const K_ARC_FLASH = "kojie_bridge_arc_flash";

export const bridgeArcFlash = {
  save: (data: ArcFlashBridgeData) => save(K_ARC_FLASH, data),
  load: () => load<ArcFlashBridgeData>(K_ARC_FLASH),
  clear: () => { try { localStorage.removeItem(K_ARC_FLASH); } catch {} },
};

// ── ALARA / Annual Dose result (dose management circular link) ────────────────
// Written by: ALARA Annual Dose Calculator
// Read by:    Guardian QS ALARA Dose Tracker (future), DoseRateStayTime
export interface AlaraBridgeData {
  totalMremYr: number;
  personType: string;
  pctOfLimit: number;
  locationCount: number;
  topLocationName: string;
  topLocationMremYr: number;
}

const K_ALARA = "kojie_bridge_alara";

export const bridgeAlara = {
  save: (data: AlaraBridgeData) => save(K_ALARA, data),
  load: () => load<AlaraBridgeData>(K_ALARA),
  clear: () => { try { localStorage.removeItem(K_ALARA); } catch {} },
};

// ── MTBF / System Reliability (mechanical → Guardian QS Program Dashboard) ────
// Written by: MTBFCalculator.tsx on every successful calculation
// Read by:    Guardian QS Program Dashboard → Infrastructure Reliability panel
export interface MtbfBridgeData {
  availability_pct: number;
  mtbf_hr: number;
  mttr_hr: number;
  failureRate: number;
}

const K_MTBF = "kojie_bridge_mtbf";

export const bridgeMtbf = {
  save: (data: MtbfBridgeData) => save(K_MTBF, data),
  load: () => load<MtbfBridgeData>(K_MTBF),
  clear: () => { try { localStorage.removeItem(K_MTBF); } catch {} },
};

// ── SLA Uptime benchmark (computer → Guardian QS Program Dashboard) ───────────
// Written by: SlaUptimeCalculator.tsx on every SLA% input change
// Read by:    Guardian QS Program Dashboard → Infrastructure Reliability panel
export interface SlaBridgeData {
  slaPercent: number;
  downtimeYearMin: number;
  downtimeMonthMin: number;
}

const K_SLA = "kojie_bridge_sla";

export const bridgeSla = {
  save: (data: SlaBridgeData) => save(K_SLA, data),
  load: () => load<SlaBridgeData>(K_SLA),
  clear: () => { try { localStorage.removeItem(K_SLA); } catch {} },
};

// ── Motor & Drive Asset Fleet (automation/controls → Guardian QS Program Dashboard) ──
// Written by: MotorDriveAssets.tsx whenever motors list changes
// Read by:    Guardian QS Program Dashboard → Operations Intelligence panel
export interface MotorBridgeData {
  totalMotors: number;
  running: number;
  down: number;
  standby: number;
  vfdCount: number;
  pmDueSoon: number;   // nextPM within 30 days
  pmOverdue: number;   // nextPM before today
}

const K_MOTORS = "kojie_bridge_motors";

export const bridgeMotors = {
  save: (data: MotorBridgeData) => save(K_MOTORS, data),
  load: () => load<MotorBridgeData>(K_MOTORS),
  clear: () => { try { localStorage.removeItem(K_MOTORS); } catch {} },
};

// ── Compliance Checker results (Pro Tools → Guardian QS Program Dashboard) ───
// Written by: ComplianceChecker.tsx whenever any check is run
// Read by:    Guardian QS Program Dashboard → Operations Intelligence panel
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

export const bridgeCompliance = {
  save: (data: ComplianceBridgeData) => save(K_COMPLIANCE, data),
  load: () => load<ComplianceBridgeData>(K_COMPLIANCE),
  clear: () => { try { localStorage.removeItem(K_COMPLIANCE); } catch {} },
};

// ── NDA Report → Waste Class auto-prefill (P1) ───────────────────────────────
// Written by: NondestructiveAssayReport.tsx after isotope rollup computes
// Read by:    WasteClassCalculator.tsx — bulk-loads ALL isotopes at once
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
  sha?: string;             // input fingerprint linking to NDA Markdown report
}

const K_NDA_ISOTOPES = "kojie_bridge_nda_isotopes";

export const bridgeNdaIsotopes = {
  save: (data: NdaIsotopesBridgeData) => save(K_NDA_ISOTOPES, data),
  load: () => load<NdaIsotopesBridgeData>(K_NDA_ISOTOPES),
  clear: () => { try { localStorage.removeItem(K_NDA_ISOTOPES); } catch {} },
};

// ── Lead-on-Pipe Hanger Schedule (P3) ─────────────────────────────────────────
// Written by: LeadOnPipeCalculator.tsx alongside Hanger Schedule CSV export
// Read by:    Future Guardian QS field-ops dashboards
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
  seismicBracingRequired: boolean;  // F_p / W_p > 0.10 per MSS SP-127
}

const K_HANGER_SCHEDULE = "kojie_bridge_hanger_schedule";

export const bridgeHangerSchedule = {
  save: (data: HangerScheduleBridgeData) => save(K_HANGER_SCHEDULE, data),
  load: () => load<HangerScheduleBridgeData>(K_HANGER_SCHEDULE),
  clear: () => { try { localStorage.removeItem(K_HANGER_SCHEDULE); } catch {} },
};
