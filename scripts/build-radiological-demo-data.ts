/**
 * Regenerate the bounded nuclear workflow data pack:
 * pnpm --filter @workspace/api-server exec tsx ../../scripts/build-radiological-demo-data.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  UPLOADED_REFERENCE, UPLOADED_SURVEY_SAMPLE, WRS_ROCS,
  SUPPLIED_FIXED_SCREENING_DCGLS, SUPPLIED_SCREENING_BASIS,
  NRC_SURFACE_SOIL_SCREENING_DCGLS, NRC_SCREENING_BASIS,
} from "../artifacts/kojie-tools/src/data/marssimReferenceDatasets";
import { calculateMultiRocMarssim, type MarssimLocation } from "../artifacts/kojie-tools/src/lib/marssimWrs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, "generated-artifacts/radiological-survey-demo");
mkdirSync(output, { recursive: true });
const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const files: Record<string, string> = {};
function put(name: string, body: string) {
  writeFileSync(resolve(output, name), body);
  files[name] = sha(body);
}
const json = (name: string, data: unknown) => put(name, `${JSON.stringify(data, null, 2)}\n`);
function sourceCsv(rows: MarssimLocation[], sheet: string) {
  return [
    ["record_id", "location", "unit", ...WRS_ROCS.map(roc => roc.id)].join(","),
    ...rows.map((row, index) => [
      `${sheet}-row-${index + 2}`, row.id, "pCi/g", ...WRS_ROCS.map(roc => row.values[roc.id]),
    ].join(",")),
  ].join("\n") + "\n";
}
put("uploaded-background.csv", sourceCsv(UPLOADED_REFERENCE, "background"));
put("uploaded-survey.csv", sourceCsv(UPLOADED_SURVEY_SAMPLE, "survey"));

const qa = [
  ["QA-01", "SYN-001", "0.8", "pCi/g", "EST"],
  ["QA-02", "SYN-002", "-0.03", "pCi/g", "EST"],
  ["QA-03", "SYN-003", "", "pCi/g", "EST"],
  ["QA-04", "SYN-004", "not-numeric", "pCi/g", "EST"],
  ["QA-05", "SYN-005", "0.7", "", "EST"],
  ["QA-06", "SYN-006", "125", "CPM", "EST"],
  ["QA-07", "SYN-007", "<0.10", "pCi/g", "ND"],
  ["QA-08", "SYN-001", "0.8", "pCi/g", "EST"],
];
put("synthetic-qa-challenges.csv", [
  "row_id,record_id,value,unit,qualifier",
  ...qa.map(row => row.join(",")),
].join("\n") + "\n");

const wrs = [
  { id: "supplied-fixed-inputs", inputs: SUPPLIED_FIXED_SCREENING_DCGLS, basis: SUPPLIED_SCREENING_BASIS },
  { id: "existing-nrc-screening-inputs", inputs: NRC_SURFACE_SOIL_SCREENING_DCGLS, basis: NRC_SCREENING_BASIS },
].map(({ id, inputs, basis }) => {
  const result = calculateMultiRocMarssim({
    reference: UPLOADED_REFERENCE, survey: UPLOADED_SURVEY_SAMPLE,
    radionuclides: WRS_ROCS.map(roc => ({ ...roc, dcgl: inputs[roc.id] })),
  });
  if (!result) throw new Error(`Unable to calculate ${id}`);
  return {
    id, inputs, basis,
    expected: {
      referenceRankSum: result.wrs.W_r, surveyRankSum: result.wrs.W_s,
      combinedRankSum: result.wrs.rankSumCheck,
      criticalRankSum: result.wrs.W_critical, criticalSource: result.wrs.criticalSource,
      z: result.wrs.Z, pApproximation: result.wrs.pValue,
      screeningNullRejected: result.wrs.rejectNull,
    },
    independentVerifierScope: "Recomputes transformed values and both rank sums; does not independently qualify the critical-value or p-value algorithm.",
  };
});
const qaCodes = [
  [], [], ["MISSING_VALUE"], ["INVALID_NUMERIC"], ["MISSING_UNIT"],
  ["UNSUPPORTED_UNIT"], ["NONDETECT_REQUIRES_DISPOSITION"], ["DUPLICATE_RECORD_ID"],
];
const negativeCount = [...UPLOADED_REFERENCE, ...UPLOADED_SURVEY_SAMPLE]
  .flatMap(row => Object.values(row.values)).filter(value => value < 0).length;
json("benchmarks.json", {
  classification: "DEMONSTRATION_AND_REGRESSION_REFERENCE_NOT_SITE_ACCEPTANCE",
  observations: { background: 21, survey: 11, radionuclideChannels: 11, numericResults: 352, negativeResultsRetained: negativeCount },
  wrs,
  qa: {
    classification: "SYNTHETIC_QA_CHALLENGE_NOT_FIELD_DATA",
    expected: qa.map((row, index) => ({ row_id: row[0], codes: qaCodes[index] })),
    expectedValidRows: 2, expectedFlaggedRows: 6,
  },
});
const workbook = "WRS_data_only_1789567710823.xlsx";
const duplicateWorkbook = "WRS_data_only(1)_1789581976874.xlsx";
const workbookHash = sha(readFileSync(resolve(root, "attached_assets", workbook)));
if (workbookHash !== sha(readFileSync(resolve(root, "attached_assets", duplicateWorkbook)))) {
  throw Error("The two supplied workbooks no longer match; review source selection.");
}
json("provenance.json", {
  classification: "DEMO_REUSE_OF_PREVIOUSLY_SUPPLIED_REFERENCE_VALUES",
  originalWorkbook: { filename: workbook, sha256: workbookHash, backgroundRows: 21, surveyRows: 11 },
  duplicateWorkbook: { filename: duplicateWorkbook, sha256: workbookHash, countedAsIndependentData: false },
  numericSource: "Existing curated MARSSIM reference datasets, transcribed from the supplied workbook. Original workbook is not included.",
  curatedSourceSha256: sha(readFileSync(resolve(root, "artifacts/kojie-tools/src/data/marssimReferenceDatasets.ts"))),
  unitBasis: "pCi/g is declared by the existing calculator configuration and supplied screening document, not independently confirmed by workbook column headings.",
  locationIds: "Repeated survey location names are retained. Unique record IDs identify worksheet rows; no replicate averaging is applied.",
  missingEvidence: ["Calibration records", "Collection timestamps", "Assay uncertainties", "MDA and qualifier dispositions", "Approved survey plan", "Site-approved DCGL basis", "Sampling-independence assessment"],
  restrictions: "Not live monitoring, instrument qualification, final-status survey acceptance, regulatory release, AI accuracy evidence or independent reviewer approval.",
  schedules: "The retained X-326 Cobra backup is separate planning context. No task-to-sample mapping, schedule dates, costs or operational authority is inferred.",
  generatedQa: "Eight explicit synthetic rows with two valid parsing cases and six known exceptions. Negative numeric values are not automatically converted to zero or non-detects.",
});
put("verify.mjs", readFileSync(resolve(root, "scripts/verify-radiological-demo-data.mjs"), "utf8"));
put("README.txt", `GUARDIAN POSSE — RADIOLOGICAL SURVEY WORKFLOW DATA PACK

DEMONSTRATION / REFERENCE DATA — NOT AN ACCEPTED SITE SURVEY

Two sources remain separate:
1. uploaded-*.csv: 21 background rows and 11 survey rows across 11 channels,
   reused from the existing curated workbook values. These are NOT newly
   generated field measurements. Repeated location IDs and negative values
   are preserved, with distinct source-row record IDs.
2. synthetic-qa-challenges.csv: eight generated QA rows, including six known
   exceptions. These are NOT operational measurements.

benchmarks.json contains two existing multi-radionuclide screening calculations
and explicit QA expectations. The ordinary supplied unit is pCi/g; provenance
and screening approval remain unverified. Replicates are not proof of sampling
independence, so a reproduced calculation is not validated survey acceptance.

INDEPENDENT CHECK
Obtain the manifest SHA-256 separately from the package provider, then run:
  node verify.mjs <independently-obtained-manifest-sha256>
Node 18+; no npm packages or network required.

The verifier checks all listed files against the supplied manifest hash,
independently recomputes location-level unity-rule values, reference adjustment
by +1, midranks and both rank sums, and checks all eight QA classifications.
It does NOT independently qualify p-values, critical values or the regulatory
applicability of either input basis.

SHA-256 checksums are NOT digital signatures. Replacing both the files and an
untrusted manifest could forge apparent consistency, which is why the caller
must supply a separately obtained manifest hash. No signer identity is proven.

This pack prepares reproducible inputs and benchmarks for the planned workflow.
It does not contain an executed AI review or signed approval. A future customer
deliverable must record actual AI execution, independent signing trust, source
approval and human review rather than claim those from this data pack.

No original private schedule backup or original workbook is redistributed.
`);
put("overview.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Radiological Survey Workflow — Demonstration Data</title>
<style>body{margin:0;background:#10232c;color:#e7eff1;font:16px/1.6 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:56px 24px}header{border-top:5px solid #c8aa64;padding-top:20px}small{color:#c8aa64;letter-spacing:.12em}h1{font-size:clamp(32px,5vw,52px);line-height:1.12}h2{margin-top:36px}section{padding:20px 24px;background:#18343e;border:1px solid #35505a;margin:20px 0}table{width:100%;border-collapse:collapse}td,th{padding:12px;text-align:left;border-bottom:1px solid #35505a}p,li{max-width:78ch}.notice{border-left:4px solid #c8aa64;padding-left:18px}code{overflow-wrap:anywhere}@media print{body{background:white;color:black}section{background:white;border-color:#777}td,th{border-color:#aaa}main{padding:0}small{color:#555}}</style>
<main><header><small>GUARDIAN POSSE · WORKFLOW DATA PACK</small><h1>Radiological survey data.<br>Traceable analysis.<br>Evidence ready for review.</h1><p class="notice"><strong>DEMONSTRATION / REFERENCE ONLY.</strong> Data and calculation benchmarks are prepared. AI execution, digital signatures, independent reviewer approval and site release are not established by this pack.</p></header>
<section><h2>Existing inputs recovered</h2><table><tr><th>Input</th><th>Contents</th></tr><tr><td>Uploaded workbook</td><td>21 background rows + 11 survey rows, 11 radionuclide channels; 352 numeric results</td></tr><tr><td>Source fidelity</td><td>${negativeCount} negative results retained; repeated locations retain distinct source-row IDs</td></tr><tr><td>New synthetic QA fixture</td><td>8 rows: 2 valid parsing cases and 6 known exceptions</td></tr><tr><td>Schedule context</td><td>X-326 planning backup remains separate; no invented task-to-sample mapping</td></tr></table></section>
<h2>A clear, testable first milestone</h2><ol><li>Import exact source records with declared units and provenance.</li><li>Validate data; AI-assisted findings must cite the original rows.</li><li>Run deterministic calculations against an explicitly selected basis.</li><li>Independently verify integrity and record human review.</li><li>Export the report, calculation basis, exceptions and verification evidence.</li></ol>
<h2>Reproducible arithmetic benchmarks</h2><table><tr><th>Existing input basis</th><th>Reference rank sum</th><th>Survey rank sum</th><th>Combined</th></tr>${wrs.map(row => `<tr><td>${row.id}</td><td>${row.expected.referenceRankSum}</td><td>${row.expected.surveyRankSum}</td><td>${row.expected.combinedRankSum}</td></tr>`).join("")}</table>
<p>These are reproducibility checks, not accuracy claims against an independently accepted site dataset. The verifier recomputes rank sums; it does not independently qualify p-values or critical values.</p>
<h2>Known QA challenges</h2><p>Missing value, nonnumeric result, missing unit, unsupported CPM conversion, unresolved non-detect and duplicate record ID. Preserve negative lab-reported values; do not silently replace them with zero.</p>
<section><h2>Important boundaries</h2><p>The workbook does not establish calibration, collection time, assay uncertainty, MDA disposition, sampling independence or approved site criteria. Existing screening inputs are not site or regulator approval. Hashes establish consistency against a separately supplied manifest hash—not signer identity, AI correctness or release authority.</p></section>
<p>See README.txt, provenance.json, benchmarks.json and verify.mjs in the accompanying package. This overview can be printed or saved as a PDF from a browser.</p></main></html>`);
const manifest = { schema: "gp-radiological-demo-data/v1", integrity: "sha256-not-a-digital-signature", files };
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
writeFileSync(resolve(output, "manifest.json"), manifestText);
const manifestSha256 = sha(manifestText);
writeFileSync(resolve(root, "generated-artifacts/radiological-survey-demo-manifest.sha256"), `${manifestSha256}  manifest.json\n`);
console.log(JSON.stringify({ output, manifestSha256, workbookSha256: workbookHash, wrs: wrs.map(row => ({ id: row.id, ...row.expected })) }, null, 2));
