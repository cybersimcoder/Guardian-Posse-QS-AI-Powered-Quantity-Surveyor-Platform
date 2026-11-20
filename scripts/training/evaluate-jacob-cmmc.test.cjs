"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const evaluator = require("./evaluate-jacob-cmmc.cjs");
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const digest = "sha256:" + "a".repeat(64);
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-evaluation-TEST-"));
  t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
  const sources = [], cases = [];
  for (const [family, count] of [22, 3, 9, 9, 11, 3, 6, 9, 2, 6, 3, 4, 16, 7].entries()) {
    for (let n = 1; n <= count; n++) {
      const id = `3.${family + 1}.${n}`;
      // 320 invented fixture identifiers; this is NOT an official source or answer.
      const objectiveIds = Array.from({length: sources.length < 100 ? 3 : 2}, (_, i) => `${id}[${String.fromCharCode(97 + i)}]`);
      const source = {sourceId: `TEST-${id}`, citation: id,
        contentExcerpt: JSON.stringify({baseline: "NIST SP 800-171 Revision 2; not Revision 3", objectiveIds})};
      sources.push({...source, sourceHash: hash(JSON.stringify(source))});
      cases.push({id, question: `TEST fixture ${id}`, expectedObjectiveIds: objectiveIds, expectedGuideObjectiveIds: objectiveIds});
    }
  }
  const data = {
    "native-retrieval-candidate.json": {schema: "jacob.cmmc.native-retrieval-candidate.v1",
      status: "DRAFT_NOT_ADMITTED_NOT_A_RUNTIME_PACK", sources},
    "evaluation-plan.json": {cases, adversarialQuestions: Array.from({length: 8}, (_, i) => `TEST challenge ${i + 1}`)},
    "source-register.json": {meaning: "SYNTHETIC TEST ONLY"},
    "applicability-source-register.json": JSON.parse(fs.readFileSync(path.join(__dirname,
      "../../docs/lsoa/cmmc-applicability-review.json"))),
  };
  for (const [name, value] of Object.entries(data)) fs.writeFileSync(path.join(directory, name), JSON.stringify(value));
  const authorization = JSON.parse(fs.readFileSync(path.join(__dirname, "../../docs/lsoa/cmmc-evaluation-authorization.json")));
  authorization.provenance = "SYNTHETIC TEST ONLY NOT AN EXECUTION AUTHORIZATION";
  authorization.pins = Object.fromEntries(Object.keys(data).map(name => [name, hash(fs.readFileSync(path.join(directory, name)))]));
  fs.writeFileSync(path.join(directory, "authorization.json"), JSON.stringify(authorization));
  fs.copyFileSync(path.join(__dirname, "evaluate-jacob-cmmc.cjs"), path.join(directory, "evaluate-jacob-cmmc.cjs"));
  fs.writeFileSync(path.join(directory, "subject-grounding.cjs"), "// TEST fixture; not a production retrieval implementation");
  const repin = () => fs.writeFileSync(path.join(directory, "kit-manifest.json"), JSON.stringify({
    schema: "jacob.cmmc.evaluation-kit.v1",
    files: Object.fromEntries([...Object.keys(data), "authorization.json", "evaluate-jacob-cmmc.cjs", "subject-grounding.cjs"]
      .map(name => [name, hash(fs.readFileSync(path.join(directory, name)))])),
  }));
  repin();
  const grounding = {
    retrieveSubjectSources: (question, pack) => pack.sources.filter(s => question.endsWith(s.citation)),
    buildSubjectMessages: (question, pack, selected) => [{role: "user", content: JSON.stringify({question, selected})}],
    cmmcAnswerWarnings: () => [],
  };
  return {directory, grounding, repin};
}
function transport(options = {}) {
  const counts = {chat: 0, show: 0};
  const model = {name: "TEST-local:latest", digest, size: 1024 * 1024, details: {format: "gguf"}};
  return {counts, fetch: async (url, init) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:11434\/api\/(?:tags|show|chat)$/);
    assert.equal(init.redirect, "error");
    const endpoint = url.split("/").at(-1);
    if (endpoint === "tags") return Response.json({models: [{...model, digest: options.drift && counts.chat ? "b".repeat(64) : digest}]});
    const body = JSON.parse(init.body);
    assert.equal(body.model, model.name);
    if (endpoint === "show") {
      counts.show++;
      return Response.json({model_info: {"general.architecture": "TEST"}, capabilities: ["completion"],
        ...(options.remote ? {remote_host: "https://remote.invalid"} : {})});
    }
    counts.chat++;
    assert.equal(body.options.num_ctx, 8192);
    assert.equal(body.stream, false);
    return Response.json({model: model.name, done: true, done_reason: options.limited ? "length" : "stop",
      message: {role: "assistant", content: "SYNTHETIC TRANSPORT FIXTURE ANSWER; NOT MODEL PERFORMANCE"},
      prompt_eval_count: 123, eval_count: 12});
  }};
}
test("all 118 fake-transport responses stay raw and unscored, with blank human review", async t => {
  const f = fixture(t), network = transport();
  const result = await evaluator.run({targetLabel: "TEST-SIMULATED-MAC", model: "all"}, f.directory,
    {platform: "darwin", grounding: f.grounding, fetch: network.fetch, memory: 16 * 1024 ** 3});
  const report = JSON.parse(fs.readFileSync(path.join(result.output, "run-report.json")));
  assert.equal(network.counts.chat, 118);
  assert.equal(report.models[0].cases.length, 118);
  assert.equal(report.status, "RAW_ANSWERS_COLLECTED_NOT_QUALIFIED");
  assert.equal(report.qualityVerdict, "NOT_SCORED_HUMAN_REVIEW_REQUIRED");
  assert.equal(report.sourceAdmission, null);
  assert.equal(report.installedReleaseAcceptance, null);
  assert.ok(report.models[0].cases[0].heuristicMissingObjectiveIdMentions.length > 0);
  assert.deepEqual(report.models[0].cases[0].answerSafetyWarnings, []);
  const cases = JSON.parse(fs.readFileSync(path.join(result.output, "evaluation-cases.json")));
  assert.equal(cases[0].reviewCriteria.length, cases[0].expectedObjectiveIds.length + 2);
  assert.match(cases.find(c => c.id === "challenge-2").reviewCriteria[0], /170\.14/);
  assert.match(fs.readFileSync(path.join(result.output, "human-review.csv"), "utf8"), /^model_tag_json,/);
});
test("non-Mac CLI environment cannot initiate inference", async t => {
  const f = fixture(t), network = transport();
  await assert.rejects(evaluator.run({targetLabel: "TEST", model: "all"}, f.directory,
    {platform: "linux", fetch: network.fetch}), /MAC_REQUIRED/);
  assert.equal(network.counts.chat, 0);
});
test("remote models are never given questions; output limits and digest drift do not qualify", async t => {
  for (const options of [{remote: true}, {limited: true}, {drift: true}]) {
    const f = fixture(t), network = transport(options);
    const result = await evaluator.run({targetLabel: "TEST-SIMULATED", model: "all"}, f.directory,
      {platform: "darwin", grounding: f.grounding, fetch: network.fetch, memory: 16 * 1024 ** 3});
    assert.equal(result.status, "INCOMPLETE_NOT_QUALIFIED");
    if (options.remote) assert.equal(network.counts.chat, 0);
    if (options.drift) assert.equal(network.counts.chat, 1);
  }
});
test("input and authorization drift fail before any model call", t => {
  const f = fixture(t), file = path.join(f.directory, "evaluation-plan.json");
  fs.appendFileSync(file, " ");
  assert.throws(() => evaluator.loadInputs(f.directory), /KIT_BYTE_DRIFT/);
  f.repin();
  assert.throws(() => evaluator.loadInputs(f.directory), /AUTHORIZATION_BYTE_DRIFT/);
});
test("sole unlettered companion objectives retain their distinct published labels", () => {
  const candidate = {sources: [{citation: "3.4.4", sourceId: "TEST", contentExcerpt: "{}"}]};
  const inputs = {candidate, manifestHash: "TEST", plan: {cases: [{id: "3.4.4", question: "3.4.4",
    expectedObjectiveIds: ["3.4.4"], expectedGuideObjectiveIds: ["3.4.4[a]"]}], adversarialQuestions: []}};
  const [item] = evaluator.casesForRun(inputs, {
    retrieveSubjectSources: () => candidate.sources, buildSubjectMessages: () => [],
  });
  assert.deepEqual(item.publishedCompanionExpectedObjectiveIds, ["3.4.4"]);
  assert.deepEqual(item.expectedObjectiveIds, ["3.4.4[a]"]);
});
test("cloud/oversized/unknown-capability models and unsafe arguments are rejected", () => {
  assert.ok(evaluator.localModelReason({details: {format: "gguf"}}, {}, 1024));
  assert.equal(evaluator.localModelReason({size: 1024, digest, details: {format: "gguf"}},
    {model_info: {"general.architecture": "TEST"}, capabilities: ["completion"]}, 1024), "NOT_RUN_MODEL_SIZE_BOUND");
  assert.throws(() => evaluator.parseArgs(["--endpoint", "https://remote.invalid"]), /INVALID_ARGUMENTS/);
  assert.throws(() => evaluator.parseArgs(["--target-label", "../private"]), /INVALID_ARGUMENTS/);
  assert.throws(() => evaluator.parseArgs([]), /TARGET_LABEL_REQUIRED/);
});
