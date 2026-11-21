import assert from "node:assert/strict";
import test from "node:test";
import display from "../dist/model-display.js";

test("known Ollama tags read naturally without implying approval or hiding other variants", () => {
  assert.equal(display.modelDisplayName("llama3.1:8b"), "Llama 3.1 (8 billion parameters)");
  assert.equal(display.modelDisplayName("llama3.2:latest"), "Llama 3.2 (default tag)");
  assert.equal(display.modelDisplayName("llama3.1:custom"), "llama3.1:custom");
  assert.equal(display.modelDisplayName("deterministic-local-health-v1"), "Local health summary (no AI model)");
});

test("the sentence follows the exact fingerprint, not the tag or hex formatting", () => {
  const digest = "46e0c10c039e019119339687c3c1757cc81b9da49709a3b3924863ba87ca666e";
  const sentence = display.modelFingerprintSentence(digest);
  assert.equal(sentence, "A bronze badger eagerly leaves a rocky forest in the morning.");
  assert.equal(display.modelFingerprintSentence(`sha256:${digest.toUpperCase()}`), sentence);
  assert.notEqual(display.modelFingerprintSentence("a" + digest.slice(1)), sentence);
  assert.equal(display.modelFingerprintSentence(undefined), undefined);
  assert.equal(display.modelFingerprintSentence("llama3.1:8b"), undefined);
  assert.equal(display.modelFingerprintSentence(digest.slice(0, 12)), undefined);
});
