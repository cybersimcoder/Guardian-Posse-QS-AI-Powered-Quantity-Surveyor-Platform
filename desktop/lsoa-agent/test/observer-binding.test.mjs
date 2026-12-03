import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { observerBinding, observerBoundToHub } = require("../dist/observer-binding.js");

test("reader binding is exact-destination and exact-credential scoped without retaining plaintext", () => {
  const token = "fixture-reader-credential";
  const binding = observerBinding("http://127.0.0.1:8080/api", token);
  assert.equal(binding.includes(token), false);
  assert.equal(observerBoundToHub("http://127.0.0.1:8080/api/", token, binding), true);
  assert.equal(observerBoundToHub("http://127.0.0.1:8081/api", token, binding), false);
  assert.equal(observerBoundToHub("http://localhost:8080/api", token, binding), false);
  assert.equal(observerBoundToHub("https://hub.example/api", token, binding), false);
  assert.equal(observerBoundToHub("http://127.0.0.1:8080/api", "other-key", binding), false);
});

test("unbound legacy, missing and malformed bindings never authorize reader traffic", () => {
  for (const binding of [undefined, "", "malformed", "{}"]) {
    assert.equal(observerBoundToHub("http://127.0.0.1:8080/api", "retained-legacy-key", binding), false);
  }
  assert.equal(observerBoundToHub("not-a-url", "retained-key", "binding"), false);
  assert.equal(observerBoundToHub("http://127.0.0.1:8080/api", undefined, "{}"), false);
});
