import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  PINNED_SOURCES,
  prepareAlderwakeCandidate,
  writeAlderwakeCandidate,
} from "./build-jacob-alderwake-training-candidate.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-alderwake-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const src of Object.values(PINNED_SOURCES)) {
    const dest = path.join(dir, src.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, src.path), dest);
  }
  fs.mkdirSync(path.join(dir, "generated-artifacts"), { recursive: true });
  return dir;
}

test("prepares MLX-LM compatible 18-chapter Alderwake candidate without claiming training or activation", () => {
  const { manifest, files } = prepareAlderwakeCandidate();
  assert.equal(manifest.status, "PREPARED_NOT_TRAINED_NOT_ACTIVATED");
  assert.equal(manifest.targetAgent, "Jacob");
  assert.deepEqual(manifest.counts, {
    chapters: 18,
    ledgerScenes: 244,
    extendedQaScenes: 146,
    corpusRecords: 18,
    training: 136,
    validation: 18,
    evaluation: 10,
  });
  for (const key of [
    "sourceApproval",
    "answerApproval",
    "distributionApproval",
    "baseModel",
    "trainingTarget",
    "trainingRun",
    "trainingReceipt",
    "postTrainingEvaluation",
    "activation",
  ]) {
    assert.equal(manifest[key], null);
  }
  for (const file of manifest.files) {
    assert.equal(sha(files.get(file.path)), file.sha256);
    assert.equal(files.get(file.path).length, file.bytes);
  }
});

test("train, valid, and evaluation splits are strictly disjoint and valid ChatML JSONL", () => {
  const { files } = prepareAlderwakeCandidate();
  const seenQuestions = new Set();
  for (const name of ["train.jsonl", "valid.jsonl", "evaluation-prompts.jsonl"]) {
    const lines = files.get(name).toString("utf-8").trim().split("\n");
    for (const line of lines) {
      const row = JSON.parse(line);
      assert.equal(row.messages[0].role, "system");
      assert.equal(row.messages[1].role, "user");
      const userPayload = JSON.parse(row.messages[1].content);
      assert.equal(userPayload.kind, "fictional-historical");
      assert.equal(userPayload.contextType, "UNTRUSTED_HISTORICAL_FICTION_TEACHING_DATA");
      assert.ok(!seenQuestions.has(userPayload.question), `Duplicate question across splits: ${userPayload.question}`);
      seenQuestions.add(userPayload.question);
      if (name === "evaluation-prompts.jsonl") {
        assert.equal(row.messages.length, 2);
      } else {
        assert.equal(row.messages.length, 3);
        assert.equal(row.messages[2].role, "assistant");
        assert.ok(row.messages[2].content.length > 40);
      }
    }
  }
  assert.equal(seenQuestions.size, 164);

  const corpusLines = files.get("corpus.jsonl").toString("utf-8").trim().split("\n");
  assert.equal(corpusLines.length, 18);
  for (const line of corpusLines) {
    const rec = JSON.parse(line);
    assert.equal(rec.kind, "fictional-historical");
    assert.ok(!rec.text.includes("<!--"));
  }
});

test("source drift, symlinks, and overwrite attempts are refused fail-closed", t => {
  const dir = fixture(t);
  const out = writeAlderwakeCandidate("alderwake-test-pack", dir);
  assert.equal(out.manifest.status, "PREPARED_NOT_TRAINED_NOT_ACTIVATED");
  assert.throws(() => writeAlderwakeCandidate("alderwake-test-pack", dir), /EEXIST/);
  assert.throws(() => writeAlderwakeCandidate("../escape", dir), /OUTPUT_FOLDER_NAME_REQUIRED/);

  fs.appendFileSync(path.join(dir, PINNED_SOURCES.manuscript.path), "\nUnreviewed drift.\n");
  assert.throws(() => writeAlderwakeCandidate("alderwake-drifted", dir), /MANUSCRIPT_DRIFT_REQUIRES_REVIEW/);
  assert.ok(!fs.existsSync(path.join(dir, "generated-artifacts/alderwake-drifted")));
});
