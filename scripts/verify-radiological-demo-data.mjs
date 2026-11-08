/**
 * Standalone reference-data verifier. Node standard library only.
 * Supply a manifest hash obtained independently of the downloaded package.
 * Checksums establish consistency, NOT signer identity or regulatory approval.
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const sha = data => createHash("sha256").update(data).digest("hex");
const assert = (condition, message) => { if (!condition) throw Error(message); };
try {
  const pinnedHash = process.argv[2];
  assert(/^[a-f0-9]{64}$/.test(pinnedHash ?? ""), "Supply the independently obtained manifest SHA-256 as the first argument.");
  const manifestBytes = readFileSync(join(dir, "manifest.json"));
  assert(sha(manifestBytes) === pinnedHash, "Manifest differs from the supplied hash.");
  const manifest = JSON.parse(manifestBytes);
  for (const [name, expected] of Object.entries(manifest.files)) {
    assert(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name), "Unsafe manifest filename.");
    assert(sha(readFileSync(join(dir, name))) === expected, `File integrity failed: ${name}`);
  }
  // This fixture deliberately uses only delimiter-free cells, not arbitrary CSV.
  const csv = name => {
    const lines = readFileSync(join(dir, name), "utf8").trimEnd().split("\n");
    const headers = lines.shift().split(",");
    return lines.map(line => {
      const cells = line.split(",");
      assert(cells.length === headers.length, `Malformed fixture: ${name}`);
      return Object.fromEntries(headers.map((header, i) => [header, cells[i]]));
    });
  };
  const background = csv("uploaded-background.csv");
  const survey = csv("uploaded-survey.csv");
  const benchmarks = JSON.parse(readFileSync(join(dir, "benchmarks.json"), "utf8"));
  const close = (a, b) => Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b));
  assert(background.length === 21 && survey.length === 11, "Reference row-count regression.");
  for (const benchmark of benchmarks.wrs) {
    const transform = row => Object.entries(benchmark.inputs)
      .reduce((sum, [nuclide, dcgl]) => sum + Number(row[nuclide]) / dcgl, 0);
    const ranked = [
      ...background.map(row => ({ group: "R", value: transform(row) + 1 })),
      ...survey.map(row => ({ group: "S", value: transform(row) })),
    ].sort((a, b) => a.value - b.value);
    let wr = 0, ws = 0;
    for (let i = 0; i < ranked.length;) {
      let j = i + 1;
      while (j < ranked.length && ranked[j].value === ranked[i].value) j++;
      const rank = (i + 1 + j) / 2;
      for (let k = i; k < j; k++) {
        if (ranked[k].group === "R") wr += rank;
        else ws += rank;
      }
      i = j;
    }
    assert(close(wr, benchmark.expected.referenceRankSum), `Reference rank mismatch: ${benchmark.id}`);
    assert(close(ws, benchmark.expected.surveyRankSum), `Survey rank mismatch: ${benchmark.id}`);
    assert(close(wr + ws, 528), "Combined rank-sum invariant failed.");
  }
  const qa = csv("synthetic-qa-challenges.csv");
  const seen = new Set();
  const findings = [];
  for (const row of qa) {
    const codes = [];
    if (seen.has(row.record_id)) codes.push("DUPLICATE_RECORD_ID");
    seen.add(row.record_id);
    if (!row.unit) codes.push("MISSING_UNIT");
    else if (row.unit !== "pCi/g") codes.push("UNSUPPORTED_UNIT");
    if (row.qualifier === "ND") codes.push("NONDETECT_REQUIRES_DISPOSITION");
    else if (row.value.trim() === "") codes.push("MISSING_VALUE");
    else if (!Number.isFinite(Number(row.value))) codes.push("INVALID_NUMERIC");
    findings.push({ row_id: row.row_id, codes });
  }
  assert(JSON.stringify(findings) === JSON.stringify(benchmarks.qa.expected), "QA challenge classification mismatch.");
  console.log(JSON.stringify({
    status: "CONSISTENCY_VERIFIED",
    hashedFiles: Object.keys(manifest.files).length,
    backgroundRows: background.length, surveyRows: survey.length,
    independentlyRecomputedRankBenchmarks: benchmarks.wrs.length,
    qaRows: qa.length, qaRowsFlagged: findings.filter(row => row.codes.length).length,
    scope: "Checksums and fixture arithmetic only; no digital signature, AI accuracy, calibration or release approval established.",
  }, null, 2));
} catch (error) {
  console.error(`NOT_VERIFIED: ${error.message}`);
  process.exitCode = 1;
}
