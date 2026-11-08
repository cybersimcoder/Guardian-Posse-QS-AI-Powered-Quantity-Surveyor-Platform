/** Refresh the small public reference fixture; never copies original uploads. */
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  UPLOADED_REFERENCE, UPLOADED_SURVEY_SAMPLE, WRS_ROCS,
  SUPPLIED_FIXED_SCREENING_DCGLS, NRC_SURFACE_SOIL_SCREENING_DCGLS,
  SUPPLIED_SCREENING_BASIS, NRC_SCREENING_BASIS,
} from "../artifacts/kojie-tools/src/data/marssimReferenceDatasets";
import { calculateMultiRocMarssim } from "../artifacts/kojie-tools/src/lib/marssimWrs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const inputs = {
  classification: "DEMO_REFERENCE_NOT_SITE_ACCEPTANCE",
  rocs: [...WRS_ROCS],
  reference: UPLOADED_REFERENCE.map((row, i) => ({ ...row, recordId: `background-row-${i + 2}` })),
  survey: UPLOADED_SURVEY_SAMPLE.map((row, i) => ({ ...row, recordId: `survey-row-${i + 2}` })),
  provenance: {
    source: "Previously supplied WRS workbook, curated reference values",
    workbook: "WRS_data_only_1789567710823.xlsx",
    workbookSha256: "b6da715504897cc5457712d4766fa1c0c62630d54b8d57e371ed477b5ab22afd",
    units: "pCi/g declared in existing calculator configuration; workbook headings do not independently establish units",
    qualifications: [
      "Original source values are not generated measurements; this is demonstration reuse, not a live site survey.",
      "Repeated locations retain distinct worksheet-row IDs and are not assumed independent samples.",
      "Negative laboratory results are retained without coercion to zero or assumed non-detects.",
      "Calibration, uncertainties, collection dates, MDA dispositions and site-approved criteria are not supplied.",
      "X-326 schedule data remains separate; no task-to-sample mapping is inferred.",
    ],
  },
};
const cases = [
  { id: "supplied-fixed-inputs", levels: SUPPLIED_FIXED_SCREENING_DCGLS, basis: SUPPLIED_SCREENING_BASIS },
  { id: "existing-nrc-screening-inputs", levels: NRC_SURFACE_SOIL_SCREENING_DCGLS, basis: NRC_SCREENING_BASIS },
].map(({ id, levels, basis }) => {
  const result = calculateMultiRocMarssim({
    reference: inputs.reference, survey: inputs.survey,
    radionuclides: inputs.rocs.map(roc => ({ ...roc, dcgl: levels[roc.id] })),
  });
  if (!result) throw Error("Invalid reference benchmark");
  return { id, levels, basis, expected: result.wrs };
});
const fixture = { inputs, cases, inputDigest: createHash("sha256").update(JSON.stringify(inputs)).digest("hex") };
writeFileSync(resolve(root, "artifacts/api-server/src/data/radiological-demo-inputs.json"), JSON.stringify(fixture, null, 2) + "\n");
console.log("Prepared bounded public reference fixture: 32 rows, 352 numeric observations.");
