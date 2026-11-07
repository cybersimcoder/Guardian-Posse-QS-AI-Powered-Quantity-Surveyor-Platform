"use strict";
const base = require("./mac-hub-archive-consolidated-review.cjs");
const id = t => t && ["word", "identifier"].includes(t.kind);
const name = t => t.kind === "identifier" ? t.value : t.value.toLowerCase();
const word = (t, v) => t?.kind === "word" && t.value.toUpperCase() === v;
const sym = (t, v) => t?.kind === "symbol" && t.value === v;
const fail = () => { throw Object.assign(Error("Targeted inventory alignment failed"),
  { code: "TARGETED_INVENTORY_ALIGNMENT_FAILED" }); };
// Public spelling candidates only. None establish installed catalog identity,
// volatility, ownership, extension version, overload or call resolution.
const PUBLIC_NAMES = new Set(("encode decode random floor ceil ceiling round abs power sqrt log ln exp " +
  "json_build_object json_build_array jsonb_build_array jsonb_extract_path_text json_extract_path_text " +
  "jsonb_pretty jsonb_set jsonb_strip_nulls array_to_string array_append array_remove array_position " +
  "unnest string_to_array regexp_replace regexp_match regexp_matches regexp_split_to_array " +
  "regexp_split_to_table substring substr left right strpos position to_char to_date to_timestamp " +
  "extract date_part age clock_timestamp statement_timestamp transaction_timestamp current_setting " +
  "convert_to convert_from repeat reverse initcap ltrim rtrim regexp_count format").split(" "));
const TYPE_NAMES = new Set(("text varchar char character numeric decimal integer int int2 int4 int8 " +
  "smallint bigint real float4 float8 double boolean bool date timestamp timestamptz interval " +
  "json jsonb uuid bytea regclass").split(" "));
const SQL_FORMS = new Set(["AND", "OR", "IS", "BETWEEN", "WHEN", "FILTER", "WITHIN"]);
const OPCLASSES = new Set(("gin_trgm_ops gist_trgm_ops jsonb_ops jsonb_path_ops array_ops tsvector_ops " +
  "text_ops varchar_ops bpchar_ops text_pattern_ops varchar_pattern_ops bpchar_pattern_ops " +
  "uuid_ops int8_ops int4_ops int2_ops timestamp_ops timestamptz_ops numeric_ops date_ops bool_ops").split(" "));
const METHODS = new Set(["btree", "gin", "gist", "hash", "spgist", "brin"]);
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
function location(row) {
  return { statementOrdinal: row.statementOrdinal, startLine: row.startLine, endLine: row.endLine };
}
function qualifiedName(t, at) {
  if (!id(t[at])) return null;
  let last = at;
  const parts = [name(t[at])];
  while (sym(t[last + 1], ".") && id(t[last + 2])) { last += 2; parts.push(name(t[last])); }
  return { last, parts, qualification: parts.length === 1 ? "UNQUALIFIED" :
    parts.length === 2 && parts[0] === "pg_catalog" ? "EXPLICIT_PG_CATALOG" : "OTHER_QUALIFIED" };
}
function indexShape(row) {
  const shape = { ...location(row), indexOrdinal: row.indexOrdinal,
    methodPublicSpelling: id(row.methodToken) && METHODS.has(name(row.methodToken))
      ? name(row.methodToken) : "IMPLICIT_OR_UNLISTED",
    simpleKeyListFromInventory: row.simpleKeyList, predicatePresent: row.predicateTokens !== null,
    keyCount: 0, keyShapeCounts: {}, operatorClassSpellingCounts: {}, operatorClassQualificationCounts: {},
    collationClauseCount: 0, operatorClassParameterClauses: 0, unsupportedKeySuffixes: 0,
    reviewStatus: "ACCESS_METHOD_OPERATOR_CLASS_COLLATION_AND_TYPE_DEPENDENCIES_NOT_VERIFIED" };
  if (!row.keyTokens) { shape.unsupportedKeySuffixes++; return shape; }
  const t = row.keyTokens;
  for (let at = 0; at < t.length;) {
    const stop = base.expressionEnd(t, at), k = t.slice(at, stop);
    if (!k.length) { shape.unsupportedKeySuffixes++; break; }
    shape.keyCount++;
    let cursor;
    const q = qualifiedName(k, 0);
    if (sym(k[0], "(") || q && sym(k[q.last + 1], "(")) {
      const end = base.endParen(k, sym(k[0], "(") ? 0 : q.last + 1);
      bump(shape.keyShapeCounts, "EXPRESSION_OR_CALL_LIKE_KEY");
      cursor = end < 0 ? k.length : end + 1;
      if (end < 0) shape.unsupportedKeySuffixes++;
    } else if (id(k[0]) && !sym(k[1], ".")) {
      bump(shape.keyShapeCounts, "COLUMN_REFERENCE_KEY"); cursor = 1;
    } else { bump(shape.keyShapeCounts, "UNCLASSIFIED_KEY"); cursor = k.length; shape.unsupportedKeySuffixes++; }
    if (word(k[cursor], "COLLATE")) {
      const collation = qualifiedName(k, cursor + 1);
      shape.collationClauseCount++;
      if (!collation) { shape.unsupportedKeySuffixes++; cursor = k.length; }
      else cursor = collation.last + 1;
    }
    if (id(k[cursor]) && !["ASC", "DESC", "NULLS"].some(v => word(k[cursor], v))) {
      const op = qualifiedName(k, cursor);
      const spelling = op.parts.at(-1);
      bump(shape.operatorClassSpellingCounts, OPCLASSES.has(spelling) ? spelling : "PRIVATE_OR_UNLISTED");
      bump(shape.operatorClassQualificationCounts, op.qualification);
      cursor = op.last + 1;
      if (sym(k[cursor], "(")) {
        shape.operatorClassParameterClauses++;
        const end = base.endParen(k, cursor);
        if (end < 0) { shape.unsupportedKeySuffixes++; cursor = k.length; }
        else cursor = end + 1;
      }
    }
    if (word(k[cursor], "ASC") || word(k[cursor], "DESC")) cursor++;
    if (word(k[cursor], "NULLS") && (word(k[cursor + 1], "FIRST") || word(k[cursor + 1], "LAST"))) cursor += 2;
    if (cursor !== k.length) shape.unsupportedKeySuffixes++;
    at = stop + 1;
  }
  return shape;
}
function predicateFeatures(t) {
  const features = new Set();
  for (let i = 0; i < t.length; i++) {
    if (word(t[i], "IS") && word(t[i + 1], "NULL")) features.add("IS_NULL_WORDS");
    if (word(t[i], "IS") && word(t[i + 1], "NOT") && word(t[i + 2], "NULL")) features.add("IS_NOT_NULL_WORDS");
    if (word(t[i], "AND") || word(t[i], "OR")) features.add("BOOLEAN_AND_OR_WORDS");
    if (word(t[i], "LIKE") || word(t[i], "ILIKE") || word(t[i], "SIMILAR")) features.add("PATTERN_MATCH_WORDS");
    if (sym(t[i], "=")) features.add("EQUALITY_SYMBOL");
    if (sym(t[i], ">") || sym(t[i], "<")) features.add("ORDER_COMPARISON_SYMBOL");
    if (sym(t[i], ":") && sym(t[i + 1], ":")) features.add("TYPECAST_SYNTAX");
    if (["string", "escapedString", "body"].includes(t[i].kind)) features.add("OPAQUE_LITERAL_PRESENT");
  }
  return [...features].sort();
}
function observedCounts(r) {
  return { statementCount: r.statementCount, expressions: r.objectAndExpressionCounts.expressions,
    nonSimpleIndexes: r.objectAndExpressionCounts.nonSimpleIndexKeyLists,
    indexPredicates: r.objectAndExpressionCounts.indexPredicates,
    unmatchedRoutines: r.routineAndTriggerSummary.originalUnmatchedRoutines,
    callSiteClasses: r.callSiteClasses };
}
function validateExpected(e) {
  if (!e || ["statementCount", "expressions", "nonSimpleIndexes", "indexPredicates", "unmatchedRoutines"]
    .some(k => !Number.isSafeInteger(e[k]) || e[k] < 0) || !e.callSiteClasses ||
    ["explicitPgCatalogKnownName", "unqualifiedKnownName", "otherQualifiedName", "otherUnqualifiedName"]
      .some(k => !Number.isSafeInteger(e.callSiteClasses[k]) || e.callSiteClasses[k] < 0)) fail();
  return { ...Object.fromEntries(["statementCount", "expressions", "nonSimpleIndexes", "indexPredicates", "unmatchedRoutines"]
    .map(k => [k, e[k]])), callSiteClasses: Object.fromEntries(
    ["explicitPgCatalogKnownName", "unqualifiedKnownName", "otherQualifiedName", "otherUnqualifiedName"]
      .map(k => [k, e.callSiteClasses[k]])) };
}
function analyze(text, { expectedInventory } = {}) {
  if (expectedInventory !== undefined) validateExpected(expectedInventory);
  const groups = new Map(), categoryCounts = {}, contextCounts = {}, publicSpellingCounts = {};
  const allCalls = { explicitPgCatalogKnownName: 0, unqualifiedKnownName: 0, otherQualifiedName: 0, otherUnqualifiedName: 0 };
  const nonSimpleIndexes = [], predicatePatterns = new Map(), predicateFeatureCounts = {};
  let expressionCount = 0, indexCount = 0, predicateCount = 0, otherOccurrences = 0;
  const inventory = base.analyze(text, {
    onExpression: row => {
      expressionCount++;
      const scan = base.callInventory(row.tokens, call => {
        bump(allCalls, call.category);
        if (!["otherQualifiedName", "otherUnqualifiedName"].includes(call.category)) return;
        otherOccurrences++; bump(contextCounts, row.kind);
        const sqlForm = row.tokens[call.last].kind === "word" && SQL_FORMS.has(call.fn.toUpperCase());
        const category = sqlForm ? "SQL_WORD_PATTERN_CANDIDATE" : PUBLIC_NAMES.has(call.fn)
          ? "PUBLIC_POSTGRES_NAME_CANDIDATE" : TYPE_NAMES.has(call.fn)
            ? "PUBLIC_TYPE_CONVERSION_NAME_CANDIDATE" : "PRIVATE_OR_UNLISTED_NAME";
        bump(categoryCounts, category);
        const publicSpelling = category === "PRIVATE_OR_UNLISTED_NAME" ? null :
          sqlForm ? call.fn.toUpperCase() : call.fn;
        if (publicSpelling) bump(publicSpellingCounts, publicSpelling);
        const q = qualifiedName(row.tokens, call.index);
        const key = JSON.stringify(q.parts); // Private map key: never emitted or hashed.
        if (!groups.has(key)) groups.set(key, { groupOrdinal: groups.size + 1, category,
          ...(publicSpelling ? { publicSpelling } : {}), qualification: q.qualification,
          occurrences: 0, contextCounts: {}, sampleLocations: [] });
        const group = groups.get(key);
        // Same spelling can be quoted function syntax or unquoted SQL syntax.
        if (group.category !== category) { group.category = "MIXED_SYNTAX_NAME_REQUIRES_REVIEW"; delete group.publicSpelling; }
        group.occurrences++; bump(group.contextCounts, row.kind);
        if (group.sampleLocations.length < 2) group.sampleLocations.push(location(row));
      });
      if (Object.keys(allCalls).some(k => scan.counts[k] !== row.scan.counts[k])) fail();
    },
    onIndex: row => {
      indexCount++;
      if (!row.simpleKeyList) nonSimpleIndexes.push(indexShape(row));
      if (row.predicateTokens !== null) {
        predicateCount++;
        const features = predicateFeatures(row.predicateTokens);
        for (const feature of features) bump(predicateFeatureCounts, feature);
        const key = JSON.stringify(features);
        if (!predicatePatterns.has(key)) predicatePatterns.set(key, { features, occurrences: 0, sampleLocation: location(row) });
        predicatePatterns.get(key).occurrences++;
      }
    }
  });
  const observed = observedCounts(inventory);
  if (expressionCount !== observed.expressions || indexCount !== inventory.objectAndExpressionCounts.indexes ||
    nonSimpleIndexes.length !== observed.nonSimpleIndexes || predicateCount !== observed.indexPredicates ||
    Object.keys(allCalls).some(k => allCalls[k] !== observed.callSiteClasses[k]) ||
    otherOccurrences !== allCalls.otherQualifiedName + allCalls.otherUnqualifiedName) fail();
  if (expectedInventory && (["statementCount", "expressions", "nonSimpleIndexes", "indexPredicates", "unmatchedRoutines"]
    .some(k => observed[k] !== expectedInventory[k]) ||
    Object.keys(allCalls).some(k => observed.callSiteClasses[k] !== expectedInventory.callSiteClasses[k]))) fail();
  const callRows = [...groups.values()].sort((a, b) =>
    Number(b.category === "PRIVATE_OR_UNLISTED_NAME") - Number(a.category === "PRIVATE_OR_UNLISTED_NAME") ||
    b.occurrences - a.occurrences || a.groupOrdinal - b.groupOrdinal);
  const patterns = [...predicatePatterns.values()].sort((a, b) => b.occurrences - a.occurrences);
  return { status: "TARGETED_ARCHIVE_SHAPES_OBSERVED",
    baselineAlignment: expectedInventory ? "MATCHES_PREVIOUS_REPORTED_COUNTS" : "INTERNAL_COUNTS_MATCH_ONLY",
    observedCounts: observed, otherCallLikeOccurrences: otherOccurrences, categoryCounts, contextCounts, publicSpellingCounts,
    callGroups: { count: groups.size, groupOrdinalScope: "THIS_RUN_ONLY_NOT_IDENTITIES_OR_HASHES",
      sampleLimit: 12, sample: callRows.slice(0, 12), omittedGroups: Math.max(0, groups.size - 12) },
    nonSimpleIndexKeys: { count: nonSimpleIndexes.length, sampleLimit: 12,
      sample: nonSimpleIndexes.slice(0, 12), omittedIndexes: Math.max(0, nonSimpleIndexes.length - 12) },
    partialIndexPredicates: { count: predicateCount, featureCounts: predicateFeatureCounts,
      featuresAre: "OVERLAPPING_TOKEN_PATTERNS_NOT_BOOLEAN_SEMANTICS",
      patternGroupCount: patterns.length, sampleLimit: 6, sample: patterns.slice(0, 6),
      omittedPatternGroups: Math.max(0, patterns.length - 6) },
    locationScope: "STATEMENT_LINE_RANGES_NOT_EXACT_CALL_TOKEN_LINES",
    publicSpellingsAre: "HARDCODED_NAME_CANDIDATES_NOT_VERIFIED_CATALOG_OBJECTS",
    privateNamesLiteralsBodiesAndUnknownDigestsReturned: false,
    remainingReview: ["ALL_CALL_RESOLUTION_AND_ARGUMENT_TYPES", "CASTS_OPERATORS_COLLATIONS_AND_INDEX_DEPENDENCIES",
      "EXTENSION_INSTALLED_CODE", "OWNERSHIP_SESSION_AND_TRIGGER_CONTEXT",
      "ROUTINES_OUTSIDE_RESTRICTIVE_POLICY", "FULL_EXECUTABLE_SCHEMA_AND_ENVIRONMENT"],
    databaseAccess: "NONE", sqlExecuted: false, localFilesWritten: false,
    semanticApproval: "NOT_ESTABLISHED", restoreApproval: "NOT_GRANTED", acceptedRecovery: "NOT_VERIFIED" };
}
module.exports = { analyze, indexShape, predicateFeatures, observedCounts, validateExpected };
