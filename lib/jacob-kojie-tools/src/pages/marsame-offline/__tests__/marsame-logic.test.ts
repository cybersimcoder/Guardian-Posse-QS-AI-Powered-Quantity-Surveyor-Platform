import { describe, it, expect } from "vitest";
import { evaluateReleaseDecision, calculateNetValue, getLimits, getMinCounts, MarsameItem, MarsameMeasurement, MarsameSurvey, digestReportData, buildCanonicalReportData } from "../logic";

describe("MARSAME Logic", () => {
  const dummySurvey: MarsameSurvey = {
    id: "survey-1",
    surveyName: "Test Survey",
    surveyType: "equipment_release",
    siteDescription: "",
    regulatoryFramework: "nrc_rg186",
    releaseScenario: "unrestricted",
    status: "planning",
    notes: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const baseItem: MarsameItem = {
    id: "item-1",
    surveyId: "survey-1",
    itemName: "Forklift",
    itemCategory: "custom",
    material: "Steel",
    inaccessibleFraction: 0.15,
    volumetricConcern: false,
    categorization: "impacted_class1",
    contaminationType: "beta_gamma",
    fixedLimitAvg: 5000,
    fixedLimitMax: 15000,
    removableLimitAvg: 1000,
    removableLimitMax: 3000,
    releaseStatus: "pending",
    minScans: 7,
    minSmears: 7,
    tagId: "",
    location: "",
    notes: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it("calculates net values correctly and preserves negatives", () => {
    expect(calculateNetValue(100)).toBe(100);
    expect(calculateNetValue(150, 50)).toBe(100);
    expect(calculateNetValue(40, 50)).toBe(-10); // preserves negatives
    expect(calculateNetValue(-5, 10)).toBe(-15);
  });

  it("returns correct NUREG-1575 min counts based on categorization", () => {
    expect(getMinCounts("impacted_class1")).toEqual({ minScans: 7, minSmears: 7 });
    expect(getMinCounts("impacted_class2")).toEqual({ minScans: 5, minSmears: 5 });
    expect(getMinCounts("impacted_class3")).toEqual({ minScans: 4, minSmears: 4 });
    expect(getMinCounts("non_impacted")).toEqual({ minScans: 0, minSmears: 0 });
  });

  it("returns correct limits for frameworks", () => {
    const limits = getLimits("nrc_rg186", "alpha");
    expect(limits.fixedAvg).toBe(1000);
    expect(limits.removableMax).toBe(600);
  });

  it("evaluates release decision: pending if insufficient scans", () => {
    const res = evaluateReleaseDecision(baseItem, [], dummySurvey);
    expect(res.releaseStatus).toBe("pending");
    expect(res.passed).toBe(false);
    expect(res.decisionBasis).toContain("Insufficient");
  });

  it("evaluates release decision: pass for non-impacted with no scans", () => {
    const nonImpacted = { ...baseItem, categorization: "non_impacted", minScans: 0, minSmears: 0 };
    const res = evaluateReleaseDecision(nonImpacted, [], dummySurvey);
    expect(res.releaseStatus).toBe("pass");
    expect(res.passed).toBe(true);
  });

  it("evaluates release decision: pass if sufficient scans and below limits", () => {
    const measurements: MarsameMeasurement[] = [];
    // 7 scans below 5000 avg, below 15000 max
    for(let i=0; i<7; i++) {
      measurements.push({
        id: `m-${i}`,
        itemId: baseItem.id,
        measurementType: "direct_scan",
        scanOrSmear: "scan",
        value: 1000,
        unit: "dpm",
        netValue: 1000,
        contaminationType: "beta_gamma",
        instrumentType: "",
        locationRef: "",
        measuredAt: "",
        measuredBy: "",
        notes: ""
      });
    }
    const res = evaluateReleaseDecision(baseItem, measurements, dummySurvey);
    expect(res.releaseStatus).toBe("pass");
    expect(res.passed).toBe(true);
    // no smears -> note about no smears
    expect(res.removableContamination.note).toBeDefined();
  });

  it("evaluates release decision: fail if max scan limit exceeded", () => {
    const measurements: MarsameMeasurement[] = [];
    for(let i=0; i<6; i++) {
      measurements.push({
        id: `m-${i}`,
        itemId: baseItem.id,
        measurementType: "direct_scan",
        scanOrSmear: "scan",
        value: 1000,
        unit: "dpm",
        netValue: 1000,
        contaminationType: "beta_gamma",
        instrumentType: "",
        locationRef: "",
        measuredAt: "",
        measuredBy: "",
        notes: ""
      });
    }
    // 1 failing measurement
    measurements.push({
      id: `m-6`,
      itemId: baseItem.id,
      measurementType: "direct_scan",
      scanOrSmear: "scan",
      value: 16000,
      unit: "dpm",
      netValue: 16000,
      contaminationType: "beta_gamma",
      instrumentType: "",
      locationRef: "",
      measuredAt: "",
      measuredBy: "",
      notes: ""
    });

    const res = evaluateReleaseDecision(baseItem, measurements, dummySurvey);
    expect(res.releaseStatus).toBe("fail");
    expect(res.passed).toBe(false);
    expect(res.decisionBasis).toContain("CONFIGURED CRITERIA NOT MET");
    expect(res.decisionBasis).toContain("16000.0 > 15000"); // max exceeded
  });

  it("evaluates threshold equality: passes if exactly equal to limit", () => {
    const measurements: MarsameMeasurement[] = [];
    for(let i=0; i<7; i++) {
      measurements.push({
        id: `m-${i}`,
        itemId: baseItem.id,
        measurementType: "direct_scan",
        scanOrSmear: "scan",
        value: 5000, // Exactly equal to fixedLimitAvg
        unit: "dpm",
        netValue: 5000,
        contaminationType: "beta_gamma",
        instrumentType: "",
        locationRef: "",
        measuredAt: "",
        measuredBy: "",
        notes: ""
      });
    }

    const res = evaluateReleaseDecision(baseItem, measurements, dummySurvey);
    expect(res.releaseStatus).toBe("pass");
    expect(res.passed).toBe(true);
    expect(res.fixedContamination.average).toBe(5000);
  });
  
  it("computes canonical report digest deterministically", async () => {
    // Requires crypto.subtle which may need polyfill in some test environments, 
    // but vitest in modern Node has globalThis.crypto available
    const data = JSON.stringify({ survey: "A", items: 5 });
    const digest1 = await digestReportData(data);
    const digest2 = await digestReportData(data);
    expect(digest1).toBe(digest2);
    expect(digest1.length).toBe(64); // SHA-256 hex string
  });

  it("binds raw, background, net, criteria, result, and NCR data into the canonical record", () => {
    const measurement: MarsameMeasurement = {
      id: "m-1", itemId: baseItem.id, measurementType: "direct_scan", scanOrSmear: "scan",
      value: 40, backgroundValue: 50, netValue: -10, unit: "dpm/100cm2",
      contaminationType: "beta_gamma", instrumentType: "GM", locationRef: "A1",
      measuredAt: "2026-09-16T12:00:00.000Z", measuredBy: "Reviewer", notes: "retained negative",
    };
    const decision = evaluateReleaseDecision(
      { ...baseItem, categorization: "non_impacted", minScans: 0 },
      [measurement],
      dummySurvey,
    );
    const canonical = buildCanonicalReportData(dummySurvey, baseItem, [measurement], [{
      id: "n-1", itemId: baseItem.id, measurementId: measurement.id, reason: "review",
      measuredValue: -10, limitValue: 0, status: "acknowledged", createdAt: "2026-09-16T12:01:00.000Z",
    }], decision);
    expect(canonical).toContain('"backgroundValue":50');
    expect(canonical).toContain('"netValue":-10');
    expect(canonical).toContain('"fixedLimitAvg":5000');
    expect(canonical).toContain('"status":"acknowledged"');
    expect(canonical).toContain('"schema":"kojie-marsame-calculation-record-v1"');
  });
});
