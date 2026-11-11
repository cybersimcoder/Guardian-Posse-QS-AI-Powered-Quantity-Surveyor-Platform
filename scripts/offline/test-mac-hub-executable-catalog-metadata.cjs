"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { SQL_SELECT, summarize } = require("./mac-hub-executable-catalog-metadata.cjs");
function fixture() {
  return {
    extensions: [{ name: "plpgsql", version: "1.0", available: true },
      { name: "vector", version: "0.8.1", available: true },
      { name: "sensitive_extension", version: "sensitive_version", available: false }],
    types: [{ kind: "ENUM", count: 5 }],
    expressions: ["DEFAULT","GENERATED_COLUMN","INDEX_EXPRESSION_OR_PREDICATE",
      "CHECK_CONSTRAINT","TRIGGER_WHEN","VIEW_OR_RULE","ROW_SECURITY_POLICY"].map(kind => ({
        kind,objects:0,routineEdges:0,nonCatalogRoutineEdges:0,operatorEdges:0,nonCatalogOperatorEdges:0,
      })),
    customRoutines:2,definerRoutines:0,configuredRoutines:0,nonPlpgsqlRoutines:0,
    eventTriggers:0,foreignServers:0,untrustedProceduralLanguages:0,
  };
}
test("catalog SELECT does not deparse definitions or execute application expressions", () => {
  assert.match(SQL_SELECT, /^WITH relations AS/);
  assert.doesNotMatch(SQL_SELECT, /\b(?:pg_get_expr|pg_get_functiondef|prosrc|probin|proargdefaults|EXECUTE|COPY|CREATE|ALTER|INSERT|UPDATE|DELETE)\b/i);
  assert.match(SQL_SELECT, /pg_available_extension_versions/);
  assert.match(SQL_SELECT, /pg_catalog\.pg_depend/);
});
test("known public extension labels are identified without approving their packages", () => {
  const v = summarize(fixture());
  assert.deepEqual(v.publicExtensions.map(e => e.identifier), ["plpgsql","vector"]);
  assert.equal(v.unknownExtensionCount, 1);
  assert.equal(v.extensionPackageProvenance, "NOT_VERIFIED_BY_CATALOG");
  assert.equal(v.restoreAuthorized, false);
  assert.equal(v.acceptedRecovery, "NOT_VERIFIED");
  assert.doesNotMatch(JSON.stringify(v), /sensitive/);
});
test("non-numeric extension versions and additional fields cannot leak into the report", () => {
  const input = fixture();
  input.extensions[0].version = "sensitive_version";
  input.types[0].name = "sensitive_type";
  input.expressions[0].sql = "sensitive_expression";
  const v = summarize(input);
  assert.equal(v.publicExtensions[0].numericVersion, "OTHER_PRIVATE_VERSION");
  assert.doesNotMatch(JSON.stringify(v), /sensitive/);
});
test("string counts, impossible edge totals and duplicate kinds fail closed", () => {
  const changes = [
    v => { v.customRoutines = "2"; },
    v => { v.definerRoutines = 3; },
    v => { v.types.push(v.types[0]); },
    v => { v.expressions[1] = v.expressions[0]; },
    v => { v.expressions[0].nonCatalogRoutineEdges = 1; },
    v => { v.extensions.push(v.extensions[0]); },
    v => { v.extensions[0].available = "true"; },
  ];
  for (const change of changes) {
    const v = fixture(); change(v);
    assert.throws(() => summarize(v), e => e.message === "EXECUTABLE_CATALOG_SHAPE_UNRECOGNIZED");
  }
});
test("zero dependency counts do not imply absence of executable effects", () => {
  const v = summarize(fixture());
  assert.match(v.dependencyCoverage, /INDIRECT_AND_TYPE_EFFECTS_NOT_COMPLETE/);
  assert.equal(v.executableSchemaReview, "INCOMPLETE_METADATA_ONLY");
  assert.equal(v.expressionsDeparsed, false);
  assert.equal(v.storedExpressionsExecuted, false);
});
test("the summarizer is self-contained for a native command without workspace imports", () => {
  const isolated = new Function("return (" + summarize.toString() + ")")();
  assert.deepEqual(isolated(fixture()), summarize(fixture()));
});
module.exports = { fixture };
