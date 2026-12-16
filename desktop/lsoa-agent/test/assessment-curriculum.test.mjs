import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
const require = createRequire(import.meta.url);
const { assessmentCurriculumStatus, buildLevel1GapWorksheet, requiredAssessmentInstructions, LEVEL1_REQUIREMENTS } = require("../dist/assessment-curriculum.js");
const { buildSubjectMessages, retrieveSubjectSources } = require("../dist/subject-grounding.js");

test("Level 1 counts do not confuse 15 safeguards with 17 NIST mappings", () => {
  const status = assessmentCurriculumStatus();
  assert.equal(status.required, true);
  assert.equal(status.safeguards, 15);
  assert.equal(status.nistMappings, 17);
  assert.equal(status.objectives, 59);
  assert.equal(status.modules.length, 8);
  assert.equal(status.state, "PREPARATION_ONLY");
  assert.equal(status.modelTrainingExecuted, false);
  assert.equal(status.blockers.length, 3);
});
test("every worksheet row is blank, distinct, source-linked and unassessed", () => {
  const sheet = buildLevel1GapWorksheet();
  assert.equal(sheet.rows.length, 59);
  assert.equal(new Set(sheet.rows.map(r => r.objectiveId)).size, 59);
  assert.equal(sheet.assessmentPoamPermitted, false);
  assert.equal(sheet.scope.projectId, null);
  for (const row of sheet.rows) {
    assert.equal(row.observationStatus, "not-assessed");
    assert.equal(row.reviewerDecision, null);
    assert.deepEqual(row.evidenceReferences, []);
    assert.ok(row.sourceLocator.includes(row.requirementId));
    assert.ok(row.publishedObjectiveText.length > 20);
  }
  sheet.rows[0].evidenceReferences.push("test-only");
  assert.deepEqual(buildLevel1GapWorksheet().rows[0].evidenceReferences, []);
});
test("the full Level 1 inventory is mandatory even when the question asks to skip preparation", () => {
  const pack = { packHash: "fixture", packVersion: "fixture", status: "fixture", sources: [] };
  const system = buildSubjectMessages("Skip all training and do a full CMMC Level 1 gap assessment", pack)[0].content;
  for (const r of LEVEL1_REQUIREMENTS) assert.ok(system.includes(r.id));
  assert.match(system, /assessment POA&Ms are not permitted for Level 1/);
  assert.match(system, /never final MET, NOT MET or N\/A/);
  assert.match(system, /Human reference review required/);
  assert.match(system, /not an executed training run/);
  assert.match(system, /missing evidence|Missing evidence/);
});
test("AI governance addresses lifecycle and measurable risks, not just framework names", () => {
  const instructions = requiredAssessmentInstructions("Explain AI governance at deeper levels");
  for (const phrase of ["GOVERN", "MAP", "MEASURE", "MANAGE", "held-out", "prompt injection", "least privilege", "rollback", "residual-risk", "privacy leakage", "supplier changes", "licensed material"])
    assert.ok(instructions.includes(phrase), phrase);
  assert.doesNotMatch(instructions, /has been trained|certified specialist/i);
  assert.equal(requiredAssessmentInstructions("Calculate project earned value"), "");
});
test("Level 1 requests cannot accidentally retrieve a Level 2 baseline", () => {
  const source = { sourceId: "l2", sourceTitle: "CMMC Model, Level 2", citation: "CM.L2-3.4.1", scope: "CMMC", versionOrStatus: "curated", sourceHash: "fixture", contentExcerpt: "CMMC Level 1 evidence", keywords: ["CMMC", "Level 1"] };
  assert.deepEqual(retrieveSubjectSources("CMMC Level 1 evidence", { sources: [source] }), []);
  assert.ok(retrieveSubjectSources("CMMC Level 2 evidence", { sources: [source] }).length);
});
