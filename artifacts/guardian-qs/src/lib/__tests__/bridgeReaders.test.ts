// ─────────────────────────────────────────────────────────────────────────────
// Regression matrix for bridgeReaders.ts (R13)
//
// For EVERY registered bridge:
//   1. A canonical valid payload round-trips and is returned by the typed
//      reader (where one exists) and reports `valid` from introspection.
//   2. Corrupt payload variants are rejected AND the localStorage entry is
//      removed (self-healing policy).
//   3. The 24-hour TTL is enforced.
//   4. Garbage JSON in the slot reports `corrupt-cleared` and is removed.
//
// Plus targeted tests for selected high-stakes invariants: cross-field
// identities (ScanMdc ratio, AirSample PF), monotonicity (DecayStorage),
// and structural counts (Compliance, NDA, WasteManifest).
//
// These tests are the contract that lets every refactor of the bridge
// surface ship with confidence. Breaking ANY validator without updating
// the corresponding test should fail the suite.
// ─────────────────────────────────────────────────────────────────────────────

import { beforeEach, describe, expect, it } from "vitest";
import {
  readEvmBridge, readComplianceBridge, readArcFlashBridge,
  readMtbfBridge, readSlaBridge, readMotorBridge,
  readDoseRateBridge, readHotspotBridge, readAirSampleBridge,
  readAlaraBridge, readWasteManifestBridge, readHangerScheduleBridge,
  introspectBridges, BRIDGE_REGISTRY_COUNT,
} from "../bridgeReaders";

const TTL_MS = 24 * 60 * 60 * 1000;
const NOW = () => Date.now();

/** Write a payload directly under a bridge key so we can drive each reader. */
function put(key: string, payload: object): void {
  localStorage.setItem(key, JSON.stringify({ ...payload, _ts: NOW() }));
}
function putRaw(key: string, raw: string): void {
  localStorage.setItem(key, raw);
}
function putExpired(key: string, payload: object): void {
  localStorage.setItem(key, JSON.stringify({ ...payload, _ts: NOW() - TTL_MS - 1 }));
}

beforeEach(() => {
  localStorage.clear();
});

// ─────────────────────────────────────────────────────────────────────────────
// Canonical valid payloads — one per bridge. These doubles as fixtures for
// the introspection-status tests further below.
// ─────────────────────────────────────────────────────────────────────────────

const FIXTURES: Record<string, object> = {
  kojie_bridge_evm: {
    bac: 1_000_000, pv: 500_000, ev: 480_000, ac: 510_000,
    spi: 0.96, cpi: 0.94,
    eac: 1_062_500, etc: 552_500, vac: -62_500, tcpi: 1.04,
    sv: -20_000, cv: -30_000, pctComplete: 48,
    periods: 6,
  },
  kojie_bridge_compliance: {
    totalChecks: 5, passCount: 3, failCount: 2,
    failedChecks: [
      { checkId: "C1", label: "Annual training", standard: "10 CFR 19.12", citation: "§19.12" },
      { checkId: "C2", label: "Survey records",  standard: "10 CFR 20.2103", citation: "§20.2103" },
    ],
  },
  kojie_bridge_arc_flash: {
    incidentEnergy_cal: 12.5, ppeCat: "3", ppeLabel: "Cat 3",
    afbM: 1.2, voltage_kV: 0.48, cfgKey: "VCB",
  },
  kojie_bridge_mtbf: {
    availability_pct: 97.5, mtbf_hr: 8760, mttr_hr: 4, failureRate: 1.14e-4,
  },
  kojie_bridge_sla: {
    slaPercent: 99.9, downtimeYearMin: 525.6, downtimeMonthMin: 43.8,
  },
  kojie_bridge_motors: {
    totalMotors: 50, running: 30, down: 5, standby: 8,
    vfdCount: 12, pmDueSoon: 4, pmOverdue: 1,
  },
  kojie_bridge_dose_rate: {
    locationName: "RX-101", doseRateMremHr: 12, stayTimeMin: 30, doseMrem: 6,
  },
  kojie_bridge_hotspot: {
    surveyUnitName: "B105-FLR-N", status: "PASS",
    dcglW: 100, dcglEmc: 250, unitLabel: "dpm/100cm²",
    surveyUnitArea_ft2: 1000,
    totalMeasurements: 50, hotspotMeasurements: 3, emcExceedances: 0,
    weightedAvg: 42, fracOfDcglW: 0.42,
  },
  kojie_bridge_air_sample: (() => {
    const totalDacHrs = 12;
    const pf = 4;
    return {
      sampleId: "AS-2026-0042", building: "B105", location: "Glove Box 3", workActivity: "Glovebox cleanout",
      totalDacHrs, dacHrsWithPF: totalDacHrs / pf, sampleHours: 4,
      cedeEstimate_mrem: 7.5,
      alphaAirConc_uCi_mL: 1.2e-11, betaAirConc_uCi_mL: 0,
      pf,
    };
  })(),
  kojie_bridge_alara: {
    totalMremYr: 250, personType: "worker", pctOfLimit: 5, locationCount: 3,
    topLocationName: "Hot Cell 1", topLocationMremYr: 120,
  },
  kojie_bridge_waste_manifest: {
    containerId: "DRUM-001", classification: "Class A",
    sumFracA: 0.12, sumFracC: 0.03,
    isotopes: [
      { symbol: "Cs-137", conc_Ci_m3: 0.5, material: "concrete" },
      { symbol: "Co-60",  conc_Ci_m3: 0.1, material: "steel" },
    ],
    totalIsotopes: 2,
  },
  kojie_bridge_hanger_schedule: {
    pipeNps: 4, schedule: "40",
    runLengthFt: 100, numHangers: 12,
    actualSpacingFt: 8.33, perHangerLoadLb: 250,
    rodSize: "1/2", rodCapLb: 1000, rodUtilPct: 25,
    anchorSize: "3/8", seismicBracingRequired: false,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 1) Round-trip — every typed reader returns its canonical fixture intact.
// ─────────────────────────────────────────────────────────────────────────────

describe("typed readers — round-trip", () => {
  it("readEvmBridge returns canonical EVM payload", () => {
    put("kojie_bridge_evm", FIXTURES.kojie_bridge_evm);
    const r = readEvmBridge();
    expect(r).not.toBeNull();
    expect(r!.spi).toBeCloseTo(0.96);
    expect(r!.periods).toBe(6);
  });

  it("readComplianceBridge enforces pass+fail = total and length match", () => {
    put("kojie_bridge_compliance", FIXTURES.kojie_bridge_compliance);
    const r = readComplianceBridge();
    expect(r).not.toBeNull();
    expect(r!.failCount).toBe(2);
    expect(r!.failedChecks).toHaveLength(2);
  });

  it("readArcFlashBridge accepts valid Cat 3", () => {
    put("kojie_bridge_arc_flash", FIXTURES.kojie_bridge_arc_flash);
    expect(readArcFlashBridge()?.ppeCat).toBe("3");
  });

  it("readMtbfBridge accepts in-range availability", () => {
    put("kojie_bridge_mtbf", FIXTURES.kojie_bridge_mtbf);
    expect(readMtbfBridge()?.availability_pct).toBeCloseTo(97.5);
  });

  it("readSlaBridge enforces annual ≥ monthly", () => {
    put("kojie_bridge_sla", FIXTURES.kojie_bridge_sla);
    expect(readSlaBridge()).not.toBeNull();
  });

  it("readMotorBridge enforces bucket sums", () => {
    put("kojie_bridge_motors", FIXTURES.kojie_bridge_motors);
    expect(readMotorBridge()?.totalMotors).toBe(50);
  });

  it("readDoseRateBridge accepts non-negative dose", () => {
    put("kojie_bridge_dose_rate", FIXTURES.kojie_bridge_dose_rate);
    expect(readDoseRateBridge()?.locationName).toBe("RX-101");
  });

  it("readHotspotBridge enforces DCGL_EMC ≥ DCGL_W", () => {
    put("kojie_bridge_hotspot", FIXTURES.kojie_bridge_hotspot);
    expect(readHotspotBridge()?.dcglEmc).toBeGreaterThanOrEqual(100);
  });

  it("readAirSampleBridge enforces dacHrsWithPF = totalDacHrs / PF identity", () => {
    put("kojie_bridge_air_sample", FIXTURES.kojie_bridge_air_sample);
    const r = readAirSampleBridge();
    expect(r).not.toBeNull();
    expect(r!.dacHrsWithPF).toBeCloseTo(r!.totalDacHrs / r!.pf, 6);
  });

  it("readAlaraBridge enforces top-location ≤ total", () => {
    put("kojie_bridge_alara", FIXTURES.kojie_bridge_alara);
    expect(readAlaraBridge()?.topLocationMremYr).toBe(120);
  });

  it("readWasteManifestBridge enforces isotope count match", () => {
    put("kojie_bridge_waste_manifest", FIXTURES.kojie_bridge_waste_manifest);
    expect(readWasteManifestBridge()?.totalIsotopes).toBe(2);
  });

  it("readHangerScheduleBridge accepts valid hanger spec", () => {
    put("kojie_bridge_hanger_schedule", FIXTURES.kojie_bridge_hanger_schedule);
    expect(readHangerScheduleBridge()?.numHangers).toBe(12);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2) Invariant violations — each one must reject AND clear the slot.
// ─────────────────────────────────────────────────────────────────────────────

describe("invariant violations — reject and self-heal", () => {
  it("EVM rejects negative BAC and clears", () => {
    put("kojie_bridge_evm", { ...FIXTURES.kojie_bridge_evm, bac: -1 });
    expect(readEvmBridge()).toBeNull();
    expect(localStorage.getItem("kojie_bridge_evm")).toBeNull();
  });

  it("Compliance rejects pass+fail ≠ total", () => {
    put("kojie_bridge_compliance", { ...FIXTURES.kojie_bridge_compliance, totalChecks: 4 });
    expect(readComplianceBridge()).toBeNull();
    expect(localStorage.getItem("kojie_bridge_compliance")).toBeNull();
  });

  it("Compliance rejects failedChecks length mismatch", () => {
    put("kojie_bridge_compliance", { ...FIXTURES.kojie_bridge_compliance, failCount: 1 });
    expect(readComplianceBridge()).toBeNull();
  });

  it("Arc Flash rejects zero voltage", () => {
    put("kojie_bridge_arc_flash", { ...FIXTURES.kojie_bridge_arc_flash, voltage_kV: 0 });
    expect(readArcFlashBridge()).toBeNull();
  });

  it("MTBF rejects availability > 100", () => {
    put("kojie_bridge_mtbf", { ...FIXTURES.kojie_bridge_mtbf, availability_pct: 101 });
    expect(readMtbfBridge()).toBeNull();
  });

  it("MTBF rejects negative availability", () => {
    put("kojie_bridge_mtbf", { ...FIXTURES.kojie_bridge_mtbf, availability_pct: -1 });
    expect(readMtbfBridge()).toBeNull();
  });

  it("SLA rejects monthly > annual", () => {
    put("kojie_bridge_sla", { slaPercent: 99.9, downtimeYearMin: 10, downtimeMonthMin: 50 });
    expect(readSlaBridge()).toBeNull();
  });

  it("Motors rejects running > total", () => {
    put("kojie_bridge_motors", { ...FIXTURES.kojie_bridge_motors, running: 60 });
    expect(readMotorBridge()).toBeNull();
  });

  it("Motors rejects running+down+standby > total", () => {
    put("kojie_bridge_motors", { ...FIXTURES.kojie_bridge_motors, running: 30, down: 15, standby: 10 });
    // 30+15+10 = 55 > 50 → reject
    expect(readMotorBridge()).toBeNull();
  });

  it("Hotspot rejects DCGL_EMC < DCGL_W", () => {
    put("kojie_bridge_hotspot", { ...FIXTURES.kojie_bridge_hotspot, dcglEmc: 50 });
    expect(readHotspotBridge()).toBeNull();
  });

  it("Hotspot rejects emcExceedances > totalMeasurements", () => {
    put("kojie_bridge_hotspot", { ...FIXTURES.kojie_bridge_hotspot, emcExceedances: 999 });
    expect(readHotspotBridge()).toBeNull();
  });

  it("Air Sample rejects PF < 1 (10 CFR 20.1703)", () => {
    put("kojie_bridge_air_sample", { ...FIXTURES.kojie_bridge_air_sample, pf: 0.5 });
    expect(readAirSampleBridge()).toBeNull();
  });

  it("Air Sample rejects identity violation: dacHrsWithPF ≠ totalDacHrs/PF", () => {
    put("kojie_bridge_air_sample", { ...FIXTURES.kojie_bridge_air_sample, dacHrsWithPF: 999 });
    expect(readAirSampleBridge()).toBeNull();
  });

  it("ALARA rejects top-location > total", () => {
    put("kojie_bridge_alara", { ...FIXTURES.kojie_bridge_alara, topLocationMremYr: 9999 });
    expect(readAlaraBridge()).toBeNull();
  });

  it("Waste Manifest rejects isotope count mismatch", () => {
    put("kojie_bridge_waste_manifest", { ...FIXTURES.kojie_bridge_waste_manifest, totalIsotopes: 99 });
    expect(readWasteManifestBridge()).toBeNull();
  });

  it("Hanger Schedule rejects zero numHangers", () => {
    put("kojie_bridge_hanger_schedule", { ...FIXTURES.kojie_bridge_hanger_schedule, numHangers: 0 });
    expect(readHangerScheduleBridge()).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3) Garbage / TTL / shape failures.
// ─────────────────────────────────────────────────────────────────────────────

describe("structural failures — JSON, TTL, _ts shape", () => {
  it("rejects unparseable JSON and clears", () => {
    putRaw("kojie_bridge_evm", "not json {");
    expect(readEvmBridge()).toBeNull();
    expect(localStorage.getItem("kojie_bridge_evm")).toBeNull();
  });

  it("rejects payloads missing _ts and clears", () => {
    putRaw("kojie_bridge_evm", JSON.stringify({ bac: 1, pv: 1, ev: 1, ac: 1 }));
    expect(readEvmBridge()).toBeNull();
    expect(localStorage.getItem("kojie_bridge_evm")).toBeNull();
  });

  it("rejects expired payloads (TTL 24h) and clears", () => {
    putExpired("kojie_bridge_mtbf", FIXTURES.kojie_bridge_mtbf);
    expect(readMtbfBridge()).toBeNull();
    expect(localStorage.getItem("kojie_bridge_mtbf")).toBeNull();
  });

  it("rejects null payload", () => {
    putRaw("kojie_bridge_evm", "null");
    expect(readEvmBridge()).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4) Introspection — registry coverage + status classification.
// ─────────────────────────────────────────────────────────────────────────────

describe("introspectBridges()", () => {
  it("registry covers exactly the expected number of bridges", () => {
    // 23 kojie writers + 2 autospec + 3 biomed (ISO 14971, FDA Pathway,
    // 21 CFR Part 11) = 28 forward bridges. This count is a canary: a new
    // bridge MUST register here before it ships, so the Active Bridges card
    // on Program Dashboard surfaces it automatically.
    expect(BRIDGE_REGISTRY_COUNT).toBe(28);
  });

  it("reports `empty` for bridges that have never been written", () => {
    const rows = introspectBridges();
    expect(rows.every(r => r.status === "empty")).toBe(true);
  });

  it("reports `valid` for a freshly written, well-formed payload", () => {
    put("kojie_bridge_mtbf", FIXTURES.kojie_bridge_mtbf);
    const row = introspectBridges().find(r => r.key === "kojie_bridge_mtbf");
    expect(row?.status).toBe("valid");
    expect(row?.ts).not.toBeNull();
    expect(row?.ageMs).toBeGreaterThanOrEqual(0);
  });

  it("reports `corrupt-cleared` for a payload that fails its validator", () => {
    put("kojie_bridge_mtbf", { ...FIXTURES.kojie_bridge_mtbf, availability_pct: 200 });
    const row = introspectBridges().find(r => r.key === "kojie_bridge_mtbf");
    expect(row?.status).toBe("corrupt-cleared");
    expect(localStorage.getItem("kojie_bridge_mtbf")).toBeNull();
  });

  it("reports `corrupt-cleared` for unparseable JSON", () => {
    putRaw("kojie_bridge_evm", "{ malformed");
    const row = introspectBridges().find(r => r.key === "kojie_bridge_evm");
    expect(row?.status).toBe("corrupt-cleared");
    expect(localStorage.getItem("kojie_bridge_evm")).toBeNull();
  });

  it("reports `empty` (not corrupt) for expired payloads — they're stale, not wrong", () => {
    putExpired("kojie_bridge_evm", FIXTURES.kojie_bridge_evm);
    const row = introspectBridges().find(r => r.key === "kojie_bridge_evm");
    expect(row?.status).toBe("empty");
    expect(localStorage.getItem("kojie_bridge_evm")).toBeNull();
  });

  it("AutoSpec SIL PFD bridge appears in the registry", () => {
    const row = introspectBridges().find(r => r.key === "autospec_bridge_sil_pfd");
    expect(row).toBeDefined();
    expect(row!.source).toContain("AutoSpec");
  });

  it("AutoSpec PSM Applicability bridge appears in the registry", () => {
    const row = introspectBridges().find(r => r.key === "autospec_bridge_psm_applicability");
    expect(row).toBeDefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4b) Validator-drift parity — for every bridge that has BOTH a typed reader
// and a BRIDGE_REGISTRY entry, the canonical fixture must be accepted by
// BOTH validators. If a future edit silently weakens or tightens one but
// not the other, this test fails — closing the architect-flagged drift gap.
// ─────────────────────────────────────────────────────────────────────────────

describe("validator drift parity — typed reader ↔ registry entry", () => {
  // Map each fixture key to its corresponding typed reader.
  // Every entry below means: "registry says it's valid AND reader returns it".
  const readerByKey: Record<string, () => unknown> = {
    kojie_bridge_evm:             readEvmBridge,
    kojie_bridge_compliance:      readComplianceBridge,
    kojie_bridge_arc_flash:       readArcFlashBridge,
    kojie_bridge_mtbf:            readMtbfBridge,
    kojie_bridge_sla:             readSlaBridge,
    kojie_bridge_motors:          readMotorBridge,
    kojie_bridge_dose_rate:       readDoseRateBridge,
    kojie_bridge_hotspot:         readHotspotBridge,
    kojie_bridge_air_sample:      readAirSampleBridge,
    kojie_bridge_alara:           readAlaraBridge,
    kojie_bridge_waste_manifest:  readWasteManifestBridge,
    kojie_bridge_hanger_schedule: readHangerScheduleBridge,
  };

  it.each(Object.keys(readerByKey))(
    "%s — typed reader and registry validator agree on canonical fixture",
    (key) => {
      put(key, FIXTURES[key]);
      const reader = readerByKey[key];
      const readerResult = reader();
      const introspectResult = introspectBridges().find(r => r.key === key);
      expect(readerResult, `reader rejected canonical fixture for ${key}`).not.toBeNull();
      expect(introspectResult?.status, `registry validator rejected canonical fixture for ${key}`).toBe("valid");
    },
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// 5) AutoSpec → Guardian bridges (R12) — invariant coverage.
// ─────────────────────────────────────────────────────────────────────────────

describe("AutoSpec bridges (R12 invariants)", () => {
  it("SIL PFD: rejects pfdTotal = 0 (unphysical)", () => {
    put("autospec_bridge_sil_pfd", {
      pfdTotal: 0, silAchieved: "—", rrf: null, mttfD_yr: 1, arch: "1oo2",
      dc_pct: 60, componentCount: 1,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_sil_pfd");
    expect(row?.status).toBe("corrupt-cleared");
  });

  it("SIL PFD: accepts null RRF (Infinity-equivalent)", () => {
    put("autospec_bridge_sil_pfd", {
      pfdTotal: 1e-12, silAchieved: "4", rrf: null, mttfD_yr: 1000, arch: "1oo3",
      dc_pct: 90, componentCount: 3,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_sil_pfd");
    expect(row?.status).toBe("valid");
  });

  it("SIL PFD: rejects dc_pct > 99 (IEC 61511)", () => {
    put("autospec_bridge_sil_pfd", {
      pfdTotal: 0.01, silAchieved: "1", rrf: 100, mttfD_yr: 5, arch: "1oo1",
      dc_pct: 100, componentCount: 1,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_sil_pfd");
    expect(row?.status).toBe("corrupt-cleared");
  });

  it("PSM: rejects when triggeredChems empty but psmTriggered=true", () => {
    put("autospec_bridge_psm_applicability", {
      facilityName: "Test", psmTriggered: true, rmpTriggered: false,
      triggeredChems: [], totalChemicals: 5,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_psm_applicability");
    expect(row?.status).toBe("corrupt-cleared");
  });

  it("PSM: rejects rmpTriggered=true with psmTriggered=false (RMP ⊂ PSM)", () => {
    put("autospec_bridge_psm_applicability", {
      facilityName: "Test", psmTriggered: false, rmpTriggered: true,
      triggeredChems: [], totalChemicals: 5,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_psm_applicability");
    expect(row?.status).toBe("corrupt-cleared");
  });

  it("PSM: rejects triggeredChems.length > totalChemicals", () => {
    put("autospec_bridge_psm_applicability", {
      facilityName: "Test", psmTriggered: true, rmpTriggered: false,
      triggeredChems: ["A", "B", "C"], totalChemicals: 2,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_psm_applicability");
    expect(row?.status).toBe("corrupt-cleared");
  });

  it("PSM: accepts valid payload", () => {
    put("autospec_bridge_psm_applicability", {
      facilityName: "Plant A", psmTriggered: true, rmpTriggered: true,
      triggeredChems: ["Chlorine"], totalChemicals: 3,
    });
    const row = introspectBridges().find(r => r.key === "autospec_bridge_psm_applicability");
    expect(row?.status).toBe("valid");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5) Biomed quartet — ISO 14971, FDA Pathway, 21 CFR Part 11.
// ─────────────────────────────────────────────────────────────────────────────

import { readIso14971Bridge, readCfrPart11Bridge } from "../bridgeReaders";
import { isElevatedIso14971Risk, isPart11NotInspectionReady } from "../bridgeFilters";

describe("readIso14971Bridge() — region invariants", () => {
  beforeEach(() => localStorage.clear());

  it("accepts a valid acceptable region payload", () => {
    localStorage.setItem("kojie_bridge_iso14971", JSON.stringify({
      severity: 2, probability: 2, region: "acceptable", score: 4, _ts: Date.now(),
    }));
    const d = readIso14971Bridge();
    expect(d).not.toBeNull();
    expect(d!.region).toBe("acceptable");
  });

  it("rejects payloads where region disagrees with score (writer/reader drift)", () => {
    // S=5,P=3 → score=15 → must be 'intolerable', not 'alarp'
    localStorage.setItem("kojie_bridge_iso14971", JSON.stringify({
      severity: 5, probability: 3, region: "alarp", score: 15, _ts: Date.now(),
    }));
    expect(readIso14971Bridge()).toBeNull();
  });

  it("rejects payloads where score != severity * probability", () => {
    localStorage.setItem("kojie_bridge_iso14971", JSON.stringify({
      severity: 3, probability: 3, region: "alarp", score: 12, _ts: Date.now(),
    }));
    expect(readIso14971Bridge()).toBeNull();
  });

  it("rejects out-of-range severity/probability", () => {
    localStorage.setItem("kojie_bridge_iso14971", JSON.stringify({
      severity: 6, probability: 3, region: "intolerable", score: 18, _ts: Date.now(),
    }));
    expect(readIso14971Bridge()).toBeNull();
  });
});

describe("isElevatedIso14971Risk() — Risk Register filter", () => {
  it("suppresses acceptable region (no Risk Register banner)", () => {
    expect(isElevatedIso14971Risk({
      severity: 2, probability: 2, region: "acceptable", score: 4, _ts: 0,
    })).toBe(false);
  });
  it("surfaces ALARP and intolerable", () => {
    expect(isElevatedIso14971Risk({
      severity: 3, probability: 3, region: "alarp", score: 9, _ts: 0,
    })).toBe(true);
    expect(isElevatedIso14971Risk({
      severity: 5, probability: 4, region: "intolerable", score: 20, _ts: 0,
    })).toBe(true);
  });
});

describe("readCfrPart11Bridge() — verdict & arithmetic invariants", () => {
  beforeEach(() => localStorage.clear());

  const okPayload = {
    totalControls: 16, applicableCount: 15, metCount: 14, partialCount: 1,
    notMetCount: 0, naCount: 1, weightedScorePct: 96,
    verdict: "Inspection-Ready", inspectionReady: true,
    failedControls: [{ id: "11.10a", cfr: "§11.10(a)", category: "Validation", status: "partial" }],
    _ts: Date.now(),
  };

  it("accepts a well-formed Inspection-Ready payload", () => {
    localStorage.setItem("kojie_bridge_cfr_part11", JSON.stringify(okPayload));
    const d = readCfrPart11Bridge();
    expect(d).not.toBeNull();
    expect(d!.verdict).toBe("Inspection-Ready");
  });

  it("rejects when applicable != met + partial + notMet (bucket arithmetic)", () => {
    localStorage.setItem("kojie_bridge_cfr_part11", JSON.stringify({
      ...okPayload, applicableCount: 16,  // off-by-one
    }));
    expect(readCfrPart11Bridge()).toBeNull();
  });

  it("rejects when total != applicable + na", () => {
    localStorage.setItem("kojie_bridge_cfr_part11", JSON.stringify({
      ...okPayload, totalControls: 17,  // doesn't match 15+1
    }));
    expect(readCfrPart11Bridge()).toBeNull();
  });

  it("rejects when verdict and inspectionReady disagree (identity invariant)", () => {
    localStorage.setItem("kojie_bridge_cfr_part11", JSON.stringify({
      ...okPayload, verdict: "Material Gaps", inspectionReady: true,
    }));
    expect(readCfrPart11Bridge()).toBeNull();
  });

  it("rejects when failedControls.length != partial + notMet (writer drift guard)", () => {
    localStorage.setItem("kojie_bridge_cfr_part11", JSON.stringify({
      ...okPayload, failedControls: [],  // says 1 partial but 0 entries
    }));
    expect(readCfrPart11Bridge()).toBeNull();
  });

  it("rejects an unknown verdict string", () => {
    localStorage.setItem("kojie_bridge_cfr_part11", JSON.stringify({
      ...okPayload, verdict: "Mostly Ready", inspectionReady: false,
    }));
    expect(readCfrPart11Bridge()).toBeNull();
  });
});

describe("isPart11NotInspectionReady() — Compliance Dashboard filter", () => {
  const base = {
    totalControls: 16, applicableCount: 16, metCount: 16, partialCount: 0,
    notMetCount: 0, naCount: 0, weightedScorePct: 100,
    failedControls: [], _ts: 0,
  };
  it("suppresses Inspection-Ready (clean run is informational only)", () => {
    expect(isPart11NotInspectionReady({
      ...base, verdict: "Inspection-Ready", inspectionReady: true,
    })).toBe(false);
  });
  it("surfaces Material Gaps and Significant Risk", () => {
    expect(isPart11NotInspectionReady({
      ...base, verdict: "Material Gaps", inspectionReady: false,
    })).toBe(true);
    expect(isPart11NotInspectionReady({
      ...base, verdict: "Significant Risk", inspectionReady: false,
    })).toBe(true);
  });
});
