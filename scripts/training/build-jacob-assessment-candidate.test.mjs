import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { prepareAssessmentCandidate } from "./build-jacob-assessment-candidate.mjs";

test("candidate binds current source, separates held-out prompts and never claims training", () => {
  const name = `jacob-assessment-test-${crypto.randomUUID()}`;
  const dir = new URL(`../../generated-artifacts/${name}`, import.meta.url);
  try {
    const { output, manifest } = prepareAssessmentCandidate(name);
    assert.equal(manifest.state, "DRAFT_REQUIRES_HUMAN_REVIEW");
    for (const k of ["sourceReview", "corpusApproval", "trainingRun", "modelDigest", "evaluation", "activation"]) assert.equal(manifest[k], null);
    for (const f of manifest.files) assert.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(output, f.path))).digest("hex"), f.sha256);
    const heldOut = JSON.parse(fs.readFileSync(path.join(output, "held-out-evaluation.json")));
    const training = fs.readFileSync(path.join(output, "train.jsonl"), "utf8") + fs.readFileSync(path.join(output, "valid.jsonl"), "utf8");
    const records = fs.readFileSync(path.join(output, "train.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
    assert.equal(records.length, 77);
    const worksheet = JSON.parse(fs.readFileSync(path.join(output, "level1-gap-worksheet.json")));
    for (const row of worksheet.rows) assert.ok(records.some(r => r.messages[1].content.includes(row.objectiveId)));
    const pack = JSON.parse(fs.readFileSync(path.join(output, "curriculum.json")));
    for (const m of pack.modules) assert.ok(records.some(r => r.messages[2].content.includes(m.lesson)));
    assert.equal(heldOut.status, "NOT_RUN");
    assert.equal(heldOut.cases.length, 12);
    for (const c of heldOut.cases) {
      assert.ok(!training.includes(c.question));
      assert.equal(c.actualAnswer, null);
      assert.equal(c.reviewerDecision, null);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(output, "level1-gap-worksheet.json"))).rows.length, 59);
    assert.throws(() => prepareAssessmentCandidate(name), /EEXIST/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test("candidate rejects output traversal and missing folder names", () => {
  for (const name of ["../escape", "/tmp/escape", "", undefined]) assert.throws(() => prepareAssessmentCandidate(name), /folder name/);
});
