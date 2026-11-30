export type ContamType = "beta_gamma" | "alpha" | "transuranic";
export type Framework = "nrc_rg186" | "doe_std5400" | "epa_marsame" | "nrc_10cfr20";

export interface ReleaseLimits {
  fixedAvg: number;
  fixedMax: number;
  removableAvg: number;
  removableMax: number;
  reference: string;
}

export const RELEASE_LIMITS: Record<Framework, Record<ContamType, ReleaseLimits>> = {
  nrc_rg186: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "NRC Regulatory Guide 1.86 Table 1 (beta-gamma emitters)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "NRC Regulatory Guide 1.86 Table 1 (natural uranium, Th-nat, Ra-226, daughters)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "NRC Regulatory Guide 1.86 Table 1 (transuranics: Pu-239, Po-210, Ra-228, U-233)" },
  },
  doe_std5400: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "DOE-STD-5400.5 Table II-1 (beta-gamma emitters)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "DOE-STD-5400.5 Table II-1 (alpha emitters, natural series)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "DOE-STD-5400.5 Table II-1 (transuranics / high-toxicity alpha)" },
  },
  epa_marsame: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "EPA 402-R-20-001 / NUREG-1575 Supp.1 (beta-gamma)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "EPA 402-R-20-001 / NUREG-1575 Supp.1 (alpha, natural series)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "EPA 402-R-20-001 / NUREG-1575 Supp.1 (transuranics)" },
  },
  nrc_10cfr20: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "10 CFR 20 Subpart E / NUREG-1757 Vol.2 (beta-gamma)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "10 CFR 20 Subpart E / NUREG-1757 Vol.2 (alpha)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "10 CFR 20 Subpart E / NUREG-1757 Vol.2 (transuranics)" },
  },
};

export function getLimits(framework: string, contamType: string): ReleaseLimits {
  const fw = (RELEASE_LIMITS[framework as Framework] ?? RELEASE_LIMITS.nrc_rg186);
  return fw[contamType as ContamType] ?? fw.beta_gamma;
}

export function getMinCounts(categorization: string): { minScans: number; minSmears: number } {
  switch (categorization) {
    case "impacted_class1": return { minScans: 7,  minSmears: 7  };
    case "impacted_class2": return { minScans: 5,  minSmears: 5  };
    case "impacted_class3": return { minScans: 4,  minSmears: 4  };
    default:                return { minScans: 0,  minSmears: 0  };
  }
}

export interface MarsameMeasurement {
  id: string;
  itemId: string;
  measurementType: string;
  scanOrSmear: "scan" | "smear";
  value: number;
  unit: string;
  backgroundValue?: number;
  netValue: number;
  contaminationType: ContamType;
  instrumentType: string;
  locationRef: string;
  measuredAt: string;
  measuredBy: string;
  notes: string;
}

export interface MarsameItem {
  id: string;
  surveyId: string;
  itemName: string;
  itemCategory: string;
  material: string;
  areaCm2?: number;
  inaccessibleFraction: number;
  volumetricConcern: boolean;
  categorization: string;
  contaminationType: ContamType;
  fixedLimitAvg: number;
  fixedLimitMax: number;
  removableLimitAvg: number;
  removableLimitMax: number;
  releaseStatus: "pending" | "pass" | "fail" | "conditional" | "not_surveyed";
  minScans: number;
  minSmears: number;
  tagId: string;
  location: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarsameSurvey {
  id: string;
  surveyName: string;
  surveyType: string;
  siteDescription: string;
  regulatoryFramework: Framework;
  releaseScenario: string;
  status: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarsameNcr {
  id: string;
  itemId: string;
  measurementId: string;
  reason: string;
  measuredValue: number;
  limitValue: number;
  status: "open" | "acknowledged" | "resolved" | "waived";
  correctiveAction?: string;
  resolution?: string;
  createdAt: string;
  closedAt?: string;
}

export interface ReleaseDecisionResult {
  releaseStatus: "pass" | "fail" | "pending";
  passed: boolean;
  scanCount: number;
  smearCount: number;
  fixedContamination: {
    average: number;
    maximum: number;
    limitAvg: number;
    limitMax: number;
    avgPass: boolean;
    maxPass: boolean;
  };
  removableContamination: {
    average: number;
    maximum: number;
    limitAvg: number;
    limitMax: number;
    avgPass: boolean;
    maxPass: boolean;
    note?: string;
  };
  decisionBasis: string;
  recommendation: string;
  regulatoryReference: string;
}

export function evaluateReleaseDecision(item: MarsameItem, measurements: MarsameMeasurement[], survey: MarsameSurvey): ReleaseDecisionResult {
  const scans = measurements.filter(m => m.scanOrSmear === "scan");
  const smears = measurements.filter(m => m.scanOrSmear === "smear");

  if (item.categorization !== "non_impacted") {
    if (scans.length < item.minScans) {
      return {
        releaseStatus: "pending" as const,
        passed: false,
        scanCount: scans.length,
        smearCount: smears.length,
        fixedContamination: { average: 0, maximum: 0, limitAvg: item.fixedLimitAvg, limitMax: item.fixedLimitMax, avgPass: false, maxPass: false },
        removableContamination: { average: 0, maximum: 0, limitAvg: item.removableLimitAvg, limitMax: item.removableLimitMax, avgPass: false, maxPass: false, note: "Pending measurements" },
        decisionBasis: `Insufficient direct scan readings: ${scans.length}/${item.minScans} configured for ${item.categorization.replace(/_/g, " ")}. No criteria result is available.`,
        recommendation: `Collect at least ${item.minScans - scans.length} more direct scan reading(s), or have a qualified reviewer revise the project criterion with a documented basis.`,
        regulatoryReference: getLimits(survey.regulatoryFramework, item.contaminationType).reference,
      };
    }
  }

  const scanVals = scans.map(m => m.netValue);
  const smearVals = smears.map(m => m.netValue);

  const scanAvg = scanVals.length ? scanVals.reduce((a, b) => a + b, 0) / scanVals.length : 0;
  const scanMax = scanVals.length ? Math.max(...scanVals) : 0;
  const smearAvg = smearVals.length ? smearVals.reduce((a, b) => a + b, 0) / smearVals.length : 0;
  const smearMax = smearVals.length ? Math.max(...smearVals) : 0;

  const fixedAvgFail = scanAvg > item.fixedLimitAvg;
  const fixedMaxFail = scanMax > item.fixedLimitMax;
  const removableAvgFail = smearVals.length > 0 && smearAvg > item.removableLimitAvg;
  const removableMaxFail = smearVals.length > 0 && smearMax > item.removableLimitMax;

  const anyFail = fixedAvgFail || fixedMaxFail || removableAvgFail || removableMaxFail;
  const released = item.categorization === "non_impacted" || (!anyFail && scans.length >= item.minScans);

  const newStatus: "pass" | "fail" | "pending" = released ? "pass" : anyFail ? "fail" : "pending";
  const limits = getLimits(survey.regulatoryFramework, item.contaminationType);

  const decisionBasis = released
    ? `CONFIGURED CRITERIA MET — ${item.contaminationType.replace(/_/g, "/")} contamination: fixed avg ${scanAvg.toFixed(1)} dpm/100cm² (criterion ${item.fixedLimitAvg}) · max ${scanMax.toFixed(1)} (criterion ${item.fixedLimitMax})${smearVals.length ? ` · removable avg ${smearAvg.toFixed(1)} (criterion ${item.removableLimitAvg}) · max ${smearMax.toFixed(1)} (criterion ${item.removableLimitMax})` : ""}. This calculation does not approve release.`
    : `CONFIGURED CRITERIA NOT MET — ${[
        fixedAvgFail ? `fixed avg ${scanAvg.toFixed(1)} > ${item.fixedLimitAvg} dpm/100cm²` : null,
        fixedMaxFail ? `fixed max ${scanMax.toFixed(1)} > ${item.fixedLimitMax} dpm/100cm²` : null,
        removableAvgFail ? `removable avg ${smearAvg.toFixed(1)} > ${item.removableLimitAvg} dpm/100cm²` : null,
        removableMaxFail ? `removable max ${smearMax.toFixed(1)} > ${item.removableLimitMax} dpm/100cm²` : null,
      ].filter(Boolean).join(" · ")}. Qualified review and disposition are required.`;

  const recommendation = released
    ? "The configured numerical criteria are met. A qualified reviewer must verify the criteria basis, survey design, instrument suitability, inaccessible-area treatment, and final disposition."
    : "Do not release based on this calculation. Investigate the exceedance, document corrective action, and obtain qualified review before any disposition.";

  return {
    releaseStatus: newStatus,
    passed: released,
    scanCount: scans.length,
    smearCount: smears.length,
    fixedContamination: {
      average: +scanAvg.toFixed(2),
      maximum: +scanMax.toFixed(2),
      limitAvg: item.fixedLimitAvg,
      limitMax: item.fixedLimitMax,
      avgPass: !fixedAvgFail,
      maxPass: !fixedMaxFail,
    },
    removableContamination: {
      average: +smearAvg.toFixed(2),
      maximum: +smearMax.toFixed(2),
      limitAvg: item.removableLimitAvg,
      limitMax: item.removableLimitMax,
      avgPass: !removableAvgFail,
      maxPass: !removableMaxFail,
      note: smearVals.length === 0 ? "No smear readings recorded — removable contamination not assessed." : undefined,
    },
    decisionBasis,
    recommendation,
    regulatoryReference: limits.reference,
  };
}

// Ensure negative nets are preserved
export function calculateNetValue(value: number, background?: number): number {
  return background !== undefined ? value - background : value;
}

export async function digestReportData(dataStr: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Web Crypto API is not available. Cannot generate digest.");
  }
  const encoder = new TextEncoder();
  const data = encoder.encode(dataStr);
  const hash = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hash));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

export function buildCanonicalReportData(
  survey: MarsameSurvey,
  item: MarsameItem,
  measurements: MarsameMeasurement[],
  ncrs: MarsameNcr[],
  decision: ReleaseDecisionResult,
): string {
  return canonicalJson({
    schema: "kojie-marsame-calculation-record-v1",
    survey,
    item,
    measurements: [...measurements].sort((a, b) => a.id.localeCompare(b.id)),
    ncrs: [...ncrs].sort((a, b) => a.id.localeCompare(b.id)),
    decision,
  });
}
