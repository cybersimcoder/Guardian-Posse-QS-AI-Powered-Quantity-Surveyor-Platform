import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { normalizeHubApiUrl, hubRegistrationError } = require("../dist/hub-connection.js");

test("Hub API URL accepts explicit local API ports and HTTPS without duplicating api", () => {
  assert.equal(normalizeHubApiUrl(" http://127.0.0.1:18080/ "), "http://127.0.0.1:18080/api");
  assert.equal(normalizeHubApiUrl("http://[::1]:18080/api/"), "http://[::1]:18080/api");
  assert.equal(normalizeHubApiUrl("https://hub.example/prefix/api/"), "https://hub.example/prefix/api");
  assert.equal(normalizeHubApiUrl(""), "");
  for (const url of [
    "http://localhost:5176", "http://localhost:5173", "http://192.168.1.2:18080",
    "https://hub.example/api/api", "https://hub.example/guardianposse-grid",
    "https://user:password@hub.example/api", "https://hub.example/api?token=private",
  ]) assert.throws(() => normalizeHubApiUrl(url));
});

test("HTTP server errors are distinguished from wrong API paths and denied authorization", () => {
  const url = "http://127.0.0.1:18080/api";
  assert.match(hubRegistrationError(500, {}, url), /reached.*server.*database\/schema/);
  assert.match(hubRegistrationError(503, {}, url), /Do not move a working listener/);
  assert.match(hubRegistrationError(404, {}, url), /route is missing/);
  assert.match(hubRegistrationError(403, {}, url), /authorization\/enrollment/);
});
