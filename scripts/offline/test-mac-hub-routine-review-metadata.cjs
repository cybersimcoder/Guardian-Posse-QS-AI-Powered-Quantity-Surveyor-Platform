"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const { SQL, summarize } = require("./mac-hub-routine-review-metadata.cjs");
const { build } = require("./build-mac-hub-recovery-preflight-command.cjs");
const routine = {
  name: "private-sensitive-name", language: "private-sensitive-language", kind: "f",
  argumentCount: 2, returnType: 2278, securityDefiner: false, hasConfig: false,
  hasArgumentDefaults: true, hasArgumentModes: false, returnsSet: false,
  hasSupport: false, hasTransforms: false, hasSqlBody: false, ownerMatchesSession: true,
};
test("private metadata stays bounded and no native identity is returned", () => {
  const result = summarize({ routines: [routine] }, [{ label: "public_reference" }]);
  assert.equal(result.results[0].repositoryReferenceRecognized, false);
  assert.equal(result.results[0].languageClass, "OTHER_PRIVATE_LANGUAGE");
  assert.equal(result.results[0].returnClass, "VOID");
  assert.equal(result.results[0].requiresPrivateReview, true);
  assert.doesNotMatch(JSON.stringify(result), /private-sensitive/);
  assert.equal(result.restoreApproval, "NOT_GRANTED_BY_METADATA_REVIEW");
});
test("metadata query reads neither definitions, defaults, config values nor ACLs", () => {
  assert.match(SQL, /^BEGIN READ ONLY;/); assert.match(SQL, /ROLLBACK;$/);
  assert.doesNotMatch(SQL, /\bp\.prosrc\b|\bp\.proargdefaults\b|\bp\.proacl\b|\bpg_get_functiondef\b/i);
  assert.match(SQL, /p\.prorettype::bigint/);
  assert.doesNotMatch(SQL, /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|CALL|COPY)\b/i);
});
test("invalid metadata fails closed without private values", () => {
  for (const drift of [{ argumentCount: -1 }, { returnType: "2278" }, { hasConfig: "false" }])
    assert.throws(() => summarize({ routines: [{ ...routine, ...drift }] }, []),
      e => e.code === "ROUTINE_REVIEW_METADATA_UNRECOGNIZED" && !e.message.includes("sensitive"));
});
test("delivery is complete, syntax valid, and diagnostics cannot be combined", () => {
  const result = build({ routineMetadata: true });
  assert.match(result.command, /^node <<'GP_ROUTINE_PRIVATE_REVIEW'/);
  assert.match(result.command, /GP_ROUTINE_PRIVATE_REVIEW\n$/);
  new (require("node:vm").Script)(result.script);
  assert.throws(() => build({ routines: true, routineMetadata: true }));
});
test("downloadable HTML contains the complete exact command without clipping", () => {
  const html = require("./export-mac-hub-routine-review.cjs").render();
  const embedded = /<textarea[^>]*>([\s\S]*?)<\/textarea>/.exec(html)[1]
    .replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  assert.equal(embedded, build({ routineMetadata: true }).command);
  assert.match(html, /not restore approval/);
  assert.doesNotMatch(html, /https?:\/\/.*<script/);
});