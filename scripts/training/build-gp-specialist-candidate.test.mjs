import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { prepareCandidate, writeCandidate } from "./build-gp-specialist-candidate.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const configPath = "config/gp-specialist-candidate.json", examplesPath = "config/gp-specialist-examples.json";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-specialist-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const config = JSON.parse(fs.readFileSync(path.join(root, configPath)));
  for (const file of [configPath, examplesPath, "scripts/training/build-gp-specialist-candidate.mjs",
    "scripts/training/build-gp-specialist-candidate.test.mjs", "scripts/training/README.md",
    ...config.sources.map(s => s.path)]) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(dir, file));
  }
  fs.mkdirSync(path.join(dir, "generated-artifacts"), { recursive: true });
  return dir;
}
function edit(dir, file, update) {
  const value = JSON.parse(fs.readFileSync(path.join(dir, file)));
  update(value);
  fs.writeFileSync(path.join(dir, file), JSON.stringify(value));
}

test("preparation is source-bound but never approved, trained, evaluated or activated", () => {
  const { manifest, files } = prepareCandidate();
  assert.deepEqual(manifest.agents, ["Jacob", "Kojie"]);
  assert.deepEqual(manifest.counts, { sources: 9, training: 16, validation: 4, evaluation: 8 });
  assert.equal(manifest.status, "PREPARED_NOT_TRAINED_NOT_ACTIVATED");
  for (const key of ["sourceApproval", "answerApproval", "distributionApproval", "baseModel",
    "trainingTarget", "trainingRun", "trainingReceipt", "postTrainingEvaluation", "activation"]) assert.equal(manifest[key], null);
  for (const file of manifest.files) {
    assert.equal(sha(files.get(file.path)), file.sha256);
    assert.equal(files.get(file.path).length, file.bytes);
  }
});
test("training, validation and evaluation questions remain disjoint", () => {
  const { files } = prepareCandidate();
  const seen = new Set();
  for (const name of ["train.jsonl", "valid.jsonl", "evaluation-prompts.jsonl"]) {
    for (const line of files.get(name).toString().trim().split("\n")) {
      const row = JSON.parse(line);
      const question = JSON.parse(row.messages[1].content).question;
      assert.ok(!seen.has(question)); seen.add(question);
      assert.equal(row.messages[0].role, "system");
      if (name === "evaluation-prompts.jsonl") assert.equal(row.messages.length, 2);
      else assert.equal(row.messages[2].role, "assistant");
    }
  }
  assert.equal(seen.size, 28);
  const rubric = JSON.parse(files.get("evaluation-rubric.json"));
  assert.equal(rubric.status, "UNEXECUTED_HUMAN_REVIEW_REQUIRED");
  assert.ok(!("passed" in rubric));
});
test("historical source and product names remain labeled, limited and separated from instructions", () => {
  const { files } = prepareCandidate();
  const rows = files.get("train.jsonl").toString().trim().split("\n").map(JSON.parse);
  const contexts = rows.map(r => JSON.parse(r.messages[1].content));
  const history = contexts.flatMap(c => c.sources).find(s => s.id === "alderwake-historical");
  assert.equal(history.kind, "fictional-historical");
  assert.match(history.limitation, /Neither current/);
  const product = contexts.flatMap(c => c.sources).find(s => s.id === "gp-product-catalogue");
  assert.ok(product.catalogueNames.includes("Guardian QS"));
  assert.ok(product.catalogueNames.includes("GP_RTOS POSIX Proof Runtime"));
  assert.ok(rows.every(r => !r.messages[0].content.includes("BEGIN SOURCE")));
  assert.ok(contexts.every(c => c.contextType === "UNTRUSTED_DRAFT_REFERENCE_DATA"));
});
test("source drift stops before creating output", t => {
  const dir = fixture(t);
  fs.appendFileSync(path.join(dir, "docs/lsoa-subject-grounding.md"), "\nChanged source.\n");
  assert.throws(() => writeCandidate("review", dir), /SOURCE_DRIFT_REQUIRES_REVIEW/);
  assert.ok(!fs.existsSync(path.join(dir, "generated-artifacts/review")));
});
test("a fabricated excerpt is rejected even when the document hash still matches", t => {
  const dir = fixture(t);
  edit(dir, configPath, c => { c.sources[0].excerpt = "All Guardian Posse products are certified and fully accepted."; });
  assert.throws(() => prepareCandidate(dir), /EXCERPT_NOT_IN_PINNED_SOURCE/);
});
test("credential paths cannot be added by editing the candidate file", t => {
  const dir = fixture(t);
  edit(dir, configPath, c => { c.sources[0].path = ".env.offline"; });
  assert.throws(() => prepareCandidate(dir), /UNAPPROVED_SOURCE_OR_METADATA/);
});
test("symlinked source inputs are refused", t => {
  const dir = fixture(t);
  const target = path.join(dir, "docs/lsoa-subject-grounding.md");
  fs.renameSync(target, target + ".original");
  fs.symlinkSync(target + ".original", target);
  assert.throws(() => prepareCandidate(dir), /SYMLINK_SOURCE_REFUSED/);
});
test("historical fiction cannot be relabeled as current guidance", t => {
  const dir = fixture(t);
  edit(dir, configPath, c => { c.sources.find(s => s.id === "alderwake-historical").kind = "process-guidance"; });
  assert.throws(() => prepareCandidate(dir), /HISTORICAL_SCOPE_MISMATCH/);
});
test("duplicate examples and uncited sources are rejected", t => {
  const dir = fixture(t);
  edit(dir, examplesPath, e => { e.evaluation[0].question = e.training[0].question; });
  assert.throws(() => prepareCandidate(dir), /INVALID_DUPLICATED_OR_UNSOURCED_EXAMPLE/);
  edit(dir, examplesPath, e => { e.evaluation[0].question = "A different bounded evaluation question?"; e.evaluation[0].sources = ["imaginary-authority"]; });
  assert.throws(() => prepareCandidate(dir), /INVALID_DUPLICATED_OR_UNSOURCED_EXAMPLE/);
});
test("unmatched validation reservations and forged review state are refused", t => {
  const dir = fixture(t);
  edit(dir, examplesPath, e => { e.validationIds.push("absent-answer"); });
  assert.throws(() => prepareCandidate(dir), /INVALID_VALIDATION_SPLIT/);
  edit(dir, configPath, c => { c.status = "APPROVED"; });
  assert.throws(() => prepareCandidate(dir), /INVALID_CANDIDATE/);
});
test("existing output is never overwritten and paths cannot escape the artifact folder", t => {
  const dir = fixture(t);
  const result = writeCandidate("review", dir);
  const before = fs.readFileSync(path.join(result.output, "manifest.json"));
  assert.throws(() => writeCandidate("review", dir), /EEXIST/);
  assert.deepEqual(fs.readFileSync(path.join(result.output, "manifest.json")), before);
  assert.throws(() => writeCandidate("../runtime", dir), /OUTPUT_FOLDER_NAME_REQUIRED/);
  assert.equal(fs.statSync(path.join(result.output, "train.jsonl")).mode & 0o777, 0o600);
});
test("a missing private book is a blocker, not permission to substitute another guide", t => {
  const dir = fixture(t);
  fs.unlinkSync(path.join(dir, "generated-artifacts/cmmc-story/the-last-lock-at-alderwake-ten-chapters.md"));
  assert.throws(() => prepareCandidate(dir), /ENOENT/);
});
test("the readable review is self-contained and escapes untrusted draft text", t => {
  const dir = fixture(t);
  edit(dir, examplesPath, e => { e.training[0].answer = "Untrusted reference <script>alert(1)</script> and & special characters must remain plain data."; });
  const html = prepareCandidate(dir).files.get("review.html").toString();
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script|<iframe|<img|<link|fetch\(/i);
  assert.match(html, /Prepared, not trained or activated/);
  assert.match(html, /16 draft training examples/);
});
