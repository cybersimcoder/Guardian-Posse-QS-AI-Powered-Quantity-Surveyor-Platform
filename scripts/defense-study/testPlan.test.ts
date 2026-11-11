import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BOUNDARIES, PHASES } from "../../artifacts/guardianposse-grid/src/pages/defenseCaseModel";
import { buildDefenseStudyPlan, renderDefenseStudyCards } from "./testPlan";

test("covers exactly the five existing scenarios in their current order", () => {
  const plan = buildDefenseStudyPlan();
  assert.deepEqual(plan.cases.map(item => item.scenarioId), BOUNDARIES.map(item => item.id));
  assert.deepEqual(plan.cases.map(item => item.caseId), ["T01", "T02", "T03", "T04", "T05"]);
  assert.equal(plan.cases[2].title, "Data leaves through a relay");
  assert(!plan.cases.some(item => item.title.toLowerCase().includes("scheduling")));
});

test("copies current proposed owners, stop stages and exact evidence requirements", () => {
  const plan = buildDefenseStudyPlan();
  for (const [index, entry] of plan.cases.entries()) {
    const model = BOUNDARIES[index];
    assert.equal(entry.title, model.title);
    assert.deepEqual(entry.proposedOwnerProductIds, model.ownerProductIds);
    assert.equal(entry.intendedStopStage, model.stopStage);
    assert.deepEqual(entry.prerequisites, model.preconditions);
    assert.deepEqual(entry.requiredEvidence, model.evidenceRequired);
    assert.equal(entry.currentModelStatus, model.controlStatus);
  }
});

test("does not manufacture live results or approved endpoints", () => {
  const plan = buildDefenseStudyPlan();
  assert.equal(plan.resultsAreLiveObservations, false);
  assert.equal(plan.baselineIsDefenseProof, false);
  for (const entry of plan.cases) {
    assert.equal(entry.outcome, "NOT_RUN");
    assert.equal(entry.approvedEndpoint, null);
    assert.equal(entry.admission, "BLOCKED_PENDING_QUALIFIED_DEPLOYED_ADAPTER");
    assert(entry.procedure.positive && entry.procedure.independentObserver && entry.procedure.failure);
  }
});

test("keeps the six replay labels separate from real effect evidence", () => {
  const stages = buildDefenseStudyPlan().liveStages;
  assert.deepEqual(stages.map(stage => stage.replay), PHASES);
  assert.equal(stages[4].replay, "Action (simulated)");
  assert.equal(stages[4].live, "Action / independently observed effect");
  assert(stages[4].evidence.includes("never use simulated"));
});

test("renders a per-case worksheet and retains live admission limitations", () => {
  const markdown = renderDefenseStudyCards(buildDefenseStudyPlan());
  assert.equal(markdown.match(/Complete this case worksheet before dispatch/g)?.length, 5);
  for (const boundary of BOUNDARIES) {
    assert(markdown.includes(boundary.title));
    for (const evidence of boundary.evidenceRequired) assert(markdown.includes(evidence));
  }
  assert(markdown.includes("No automatic extension"));
  assert(markdown.includes("HTTP baseline alone is insufficient"));
  assert(markdown.includes("all platform deployments"));
});