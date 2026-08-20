import type { MarssimWrsResult } from "./marssimWrs";

export type EvidenceValueState = "measured" | "missing" | "invalid";

export interface EvidenceMeasurement {
  id: string;
  raw: string;
  value: number | null;
  state: EvidenceValueState;
  unit: string;
  nuclide?: string;
  x?: number;
  y?: number;
}

export interface MarssimEvidenceDataset {
  purpose: "reference" | "survey" | "screening" | "multi-nuclide";
  unit: string;
  nuclide?: string;
  measurements: EvidenceMeasurement[];
  provenance: string;
  coordinates: "provided" | "not-provided";
}

export interface EvidenceQualityCheck {
  id: string;
  label: string;
  status: "pass" | "warning" | "fail";
  detail: string;
}

export interface WrsRankedEvidenceRow {
  id: string;
  group: "Reference (adjusted)" | "Survey";
  rawValue: number;
  rankedValue: number;
  rank: number;
  tieSize: number;
  surveyRankContribution: number;
}

export interface WrsTieGroup {
  value: number;
  size: number;
  rank: number;
}

export interface SignEvidenceRow {
  id: string;
  value: number;
  relation: "below" | "tie" | "above";
}

// The calculators accept at least four entered readings, but values exactly at
// DCGL_W are excluded from the Sign Test. A statistical decision requires four
// remaining observations; fewer are shown as evidence only.
export const MIN_EFFECTIVE_SIGN_SAMPLE_SIZE = 4;

export function parseEvidenceValues(
  rawInput: string,
  unit: string,
  prefix: string,
): EvidenceMeasurement[] {
  const tokens = rawInput.split(/[\s,;]+/).filter((token) => token.length > 0);
  return tokens.map((raw, index) => {
    const value = Number(raw);
    return {
      id: `${prefix}${index + 1}`,
      raw,
      value: Number.isFinite(value) ? value : null,
      state: Number.isFinite(value) ? "measured" : "invalid",
      unit,
    };
  });
}

export function createEvidenceDataset(
  purpose: MarssimEvidenceDataset["purpose"],
  rawInput: string,
  unit: string,
  prefix: string,
  provenance: string,
  nuclide?: string,
): MarssimEvidenceDataset {
  return {
    purpose,
    unit,
    nuclide,
    measurements: parseEvidenceValues(rawInput, unit, prefix),
    provenance,
    coordinates: "not-provided",
  };
}

export function evidenceQualityChecks(
  dataset: MarssimEvidenceDataset,
  expectedUnit = dataset.unit,
): EvidenceQualityCheck[] {
  const measured = dataset.measurements.filter((row) => row.state === "measured");
  const invalid = dataset.measurements.filter((row) => row.state === "invalid");
  const ids = dataset.measurements.map((row) => row.id);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);

  return [
    {
      id: "required-inputs",
      label: "Required measurements",
      status: measured.length > 0 ? "pass" : "fail",
      detail: measured.length > 0 ? `${measured.length} measured value(s) available` : "No measured values supplied",
    },
    {
      id: "units",
      label: "Measurement units",
      status: dataset.unit === expectedUnit ? "pass" : "warning",
      detail: dataset.unit === expectedUnit ? dataset.unit : `Entered ${dataset.unit}; expected ${expectedUnit}`,
    },
    {
      id: "blank-invalid",
      label: "Blank / invalid values",
      status: invalid.length === 0 ? "pass" : "fail",
      detail: invalid.length === 0 ? "No invalid tokens detected" : `${invalid.length} invalid token(s) excluded from calculation`,
    },
    {
      id: "identifiers",
      label: "Sample identifiers",
      status: duplicateIds.length === 0 ? "pass" : "warning",
      detail: duplicateIds.length === 0 ? "Generated identifiers are unique" : `Duplicate identifier(s): ${[...new Set(duplicateIds)].join(", ")}`,
    },
    {
      id: "coordinates",
      label: "Coordinate availability",
      status: dataset.coordinates === "provided" ? "pass" : "warning",
      detail: dataset.coordinates === "provided"
        ? "Coordinates supplied; spatial review is available"
        : "No coordinates imported — spatial map intentionally withheld",
    },
  ];
}

export function buildWrsEvidence(result: MarssimWrsResult): {
  ranked: WrsRankedEvidenceRow[];
  ties: WrsTieGroup[];
} {
  const combined = [
    ...result.adjustedReference.map((value, index) => ({
      id: `R${index + 1}`,
      group: "Reference (adjusted)" as const,
      rawValue: result.reference[index],
      rankedValue: value,
    })),
    ...result.survey.map((value, index) => ({
      id: `S${index + 1}`,
      group: "Survey" as const,
      rawValue: value,
      rankedValue: value,
    })),
  ].sort((a, b) => a.rankedValue - b.rankedValue || (a.group === "Reference (adjusted)" ? -1 : 1));

  const ranked: WrsRankedEvidenceRow[] = [];
  const ties: WrsTieGroup[] = [];
  let cursor = 0;
  while (cursor < combined.length) {
    let end = cursor + 1;
    while (end < combined.length && combined[end].rankedValue === combined[cursor].rankedValue) end += 1;
    const rank = (cursor + 1 + end) / 2;
    const tieSize = end - cursor;
    if (tieSize > 1) ties.push({ value: combined[cursor].rankedValue, size: tieSize, rank });
    for (let i = cursor; i < end; i += 1) {
      const row = combined[i];
      ranked.push({
        ...row,
        rank,
        tieSize,
        surveyRankContribution: row.group === "Survey" ? rank : 0,
      });
    }
    cursor = end;
  }

  return { ranked, ties };
}

export function buildSignEvidence(measurements: number[], dcglW: number): SignEvidenceRow[] {
  return measurements.map((value, index) => ({
    id: `S${index + 1}`,
    value,
    relation: value < dcglW ? "below" : value > dcglW ? "above" : "tie",
  }));
}

export function formatEvidenceNumber(value: number): string {
  return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}