"use strict";
const review = require("./mac-hub-archive-review.cjs");
const routinePolicy = require("./mac-hub-archive-routine-policy.cjs");
const word = (t, v) => t?.kind === "word" && t.value.toUpperCase() === v;
const id = t => t && ["word", "identifier"].includes(t.kind);
const name = t => t.kind === "identifier" ? t.value : t.value.toLowerCase();
const symbol = (t, v) => t?.kind === "symbol" && t.value === v;
const BUILTINS = new Set(["now", "nextval", "setval", "set_config", "lower", "upper",
  "length", "char_length", "octet_length", "btrim", "trim", "replace", "concat",
  "concat_ws", "to_tsvector", "to_tsquery", "plainto_tsquery", "jsonb_build_object",
  "jsonb_typeof", "jsonb_array_length", "array_length", "cardinality",
  "gen_random_uuid", "uuid_generate_v4", "date_trunc", "timezone", "md5", "digest"]);
const SYNTAX = new Set(["CHECK", "IN", "NOT", "EXISTS", "ARRAY", "ROW", "CAST",
  "COALESCE", "NULLIF", "GREATEST", "LEAST", "ANY", "ALL", "SOME", "OVER"]);
const SESSION_SETTINGS = new Set(["statement_timeout", "lock_timeout",
  "idle_in_transaction_session_timeout", "transaction_timeout", "client_encoding",
  "standard_conforming_strings", "check_function_bodies", "xmloption",
  "client_min_messages", "row_security", "default_tablespace", "default_table_access_method"]);
function endParen(t, start) {
  if (!symbol(t[start], "(")) return -1;
  let depth = 0;
  for (let i = start; i < t.length; i++) {
    if (symbol(t[i], "(")) depth++;
    if (symbol(t[i], ")") && --depth === 0) return i;
  }
  return -1;
}
function afterName(t, at) {
  if (!id(t[at])) return -1;
  return symbol(t[at + 1], ".") && id(t[at + 2]) ? at + 3 : at + 1;
}
function enumShape(t) {
  const at = afterName(t, 2);
  if (at < 0 || !word(t[at], "AS") || !word(t[at + 1], "ENUM") ||
      !symbol(t[at + 2], "(") || endParen(t, at + 2) !== t.length - 1) return null;
  const labels = t.slice(at + 3, -1);
  if (!labels.length) return 0;
  if (labels.length % 2 === 0 || labels.some((v, i) =>
    i % 2 ? !symbol(v, ",") : v.kind !== "string")) return null;
  return (labels.length + 1) / 2;
}
function expressionEnd(t, at, stopWords = []) {
  let depth = 0, brackets = 0, cases = 0;
  for (let i = at; i < t.length; i++) {
    if (!depth && !brackets && !cases && (symbol(t[i], ",") || symbol(t[i], ")") ||
      i > at && stopWords.some(w => word(t[i], w)))) return i;
    if (symbol(t[i], "(")) depth++;
    else if (symbol(t[i], ")")) depth--;
    if (symbol(t[i], "[")) brackets++;
    else if (symbol(t[i], "]")) brackets--;
    if (word(t[i], "CASE")) cases++;
    else if (word(t[i], "END") && cases) cases--;
  }
  return t.length;
}
function generatedAs(t, i) {
  if (!word(t[i], "GENERATED")) return -1;
  if (word(t[i + 1], "ALWAYS") && word(t[i + 2], "AS")) return i + 2;
  if (word(t[i + 1], "BY") && word(t[i + 2], "DEFAULT") && word(t[i + 3], "AS")) return i + 3;
  return -1;
}
function tableElements(t) {
  let at = word(t[1], "UNLOGGED") ? 3 : 2;
  if (word(t[at], "IF") && word(t[at + 1], "NOT") && word(t[at + 2], "EXISTS")) at += 3;
  at = afterName(t, at);
  const end = endParen(t, at);
  if (at < 0 || end < 0) return null;
  const parts = [];
  let start = at + 1;
  while (start < end) {
    const stop = expressionEnd(t, start);
    if (stop > end || stop === start) return null;
    parts.push(t.slice(start, stop));
    start = stop + 1;
  }
  return parts;
}
// Extract only bounded expression spans. Declaration/type tokens, identity
// options and the remainder of a table are never rescanned as expressions.
function expressionSpans(t, { table = false, defaults = true, generated = true } = {}) {
  const parts = table ? tableElements(t) : [t];
  const out = { spans: [], identities: 0, unsupported: 0 };
  if (!parts) { out.unsupported++; return out; }
  for (const p of parts) {
    const tableConstraint = table && ["CONSTRAINT", "CHECK", "PRIMARY", "UNIQUE", "FOREIGN", "EXCLUDE"]
      .some(v => word(p[0], v));
    for (let i = 0; i < p.length; i++) {
      if (word(p[i], "CHECK") && symbol(p[i + 1], "(")) {
        const end = endParen(p, i + 1);
        if (end < 0) { out.unsupported++; break; }
        out.spans.push({ kind: "CHECK_CONSTRAINT", tokens: p.slice(i + 2, end) });
        i = end; continue;
      }
      const as = generated && !tableConstraint ? generatedAs(p, i) : -1;
      if (generated && !tableConstraint && word(p[i], "GENERATED") && as < 0 &&
        (word(p[i + 1], "ALWAYS") || word(p[i + 1], "BY"))) {
        out.unsupported++; break;
      }
      if (as >= 0) {
        if (word(p[as + 1], "IDENTITY")) {
          out.identities++;
          i = as + 1;
          if (symbol(p[i + 1], "(")) {
            const end = endParen(p, i + 1);
            if (end < 0) { out.unsupported++; break; }
            i = end;
          }
        } else if (symbol(p[as + 1], "(")) {
          const end = endParen(p, as + 1);
          if (end < 0) { out.unsupported++; break; }
          out.spans.push({ kind: "GENERATED_COLUMN_EXPRESSION", tokens: p.slice(as + 2, end) });
          if (!word(p[end + 1], "STORED") && !word(p[end + 1], "VIRTUAL")) out.unsupported++;
          i = end;
        } else { out.unsupported++; break; }
        continue;
      }
      if (defaults && !tableConstraint && i > 0 && word(p[i], "DEFAULT") &&
        !(table && word(p[i - 1], "SET"))) {
        const end = expressionEnd(p, i + 1,
          ["NOT", "NULL", "CONSTRAINT", "CHECK", "PRIMARY", "UNIQUE", "REFERENCES", "COLLATE", "GENERATED"]);
        if (end <= i + 1) out.unsupported++;
        else out.spans.push({ kind: "COLUMN_DEFAULT", tokens: p.slice(i + 1, end) });
        i = Math.max(i, end - 1); continue;
      }
      if (symbol(p[i], "(")) {
        const end = endParen(p, i);
        if (end < 0) { out.unsupported++; break; }
        i = end;
      }
    }
  }
  return out;
}
function callInventory(t, onCall) {
  const counts = { explicitPgCatalogKnownName: 0, unqualifiedKnownName: 0,
    otherQualifiedName: 0, otherUnqualifiedName: 0 };
  const publicNames = {}, parentheses = [];
  let castTypeModifierSites = 0;
  for (let i = 0; i < t.length; i++) {
    if (symbol(t[i], "(")) parentheses.push(i);
    if (symbol(t[i], ")")) parentheses.pop();
    if (!id(t[i]) || symbol(t[i - 1], ".")) continue;
    let last = i;
    while (symbol(t[last + 1], ".") && id(t[last + 2])) last += 2;
    if (!symbol(t[last + 1], "(")) continue;
    const qualified = last !== i;
    if (!qualified && t[i].kind === "word" && SYNTAX.has(t[i].value.toUpperCase())) continue;
    let typeStart = i;
    if (word(t[i], "VARYING") && (word(t[i - 1], "CHARACTER") || word(t[i - 1], "BIT")) ||
      word(t[i], "PRECISION") && word(t[i - 1], "DOUBLE")) typeStart--;
    const castContext = symbol(t[typeStart - 2], ":") && symbol(t[typeStart - 1], ":") ||
      word(t[typeStart - 1], "AS") && word(t[parentheses.at(-1) - 1], "CAST");
    if (castContext) {
      // Type modifiers can have dependencies too; exclude their numeric
      // parameters from function-name counting, not from semantic review.
      const end = endParen(t, last + 1);
      const parameters = end >= 0 ? t.slice(last + 2, end) : [];
      if (end >= 0 && parameters.length && parameters.every(v =>
        v.kind === "symbol" && /^[0-9,+-]$/.test(v.value))) {
        castTypeModifierSites++; i = end; continue;
      }
    }
    const fn = name(t[last]), known = BUILTINS.has(fn);
    const category = qualified ? last === i + 2 && name(t[i]) === "pg_catalog" && known
      ? "explicitPgCatalogKnownName" : "otherQualifiedName"
      : known ? "unqualifiedKnownName" : "otherUnqualifiedName";
    counts[category]++;
    if (known) publicNames[fn] = (publicNames[fn] || 0) + 1;
    if (onCall) onCall({ index: i, last, fn, qualified, category });
    i = last;
  }
  return { counts, publicNames, castTypeModifierSites };
}
function analyze(text, { onExpression, onIndex } = {}) {
  const parsed = review.statements(text), classes = {}, expressionClasses = {};
  const featureCounts = {}, sites = [], calls = {
    explicitPgCatalogKnownName: 0, unqualifiedKnownName: 0,
    otherQualifiedName: 0, otherUnqualifiedName: 0
  }, publicCalls = {};
  const counts = { enumTypes: 0, enumLabels: 0, otherTypes: 0, extensions: 0,
    otherExtensions: 0, tables: 0, sequences: 0, indexes: 0, simpleColumnIndexes: 0,
    nonSimpleIndexKeyLists: 0, indexPredicates: 0, defaults: 0, generatedExpressions: 0,
    checks: 0, identityClauses: 0, unsupportedExpressionBoundaries: 0,
    primaryOrUniqueConstraints: 0, foreignKeys: 0, otherConstraints: 0,
    ownershipStatements: 0, grantRevokeStatements: 0, routineBodies: 0,
    unknownSessionSettings: 0, unclassifiedStatements: 0, expressions: 0 };
  const settings = {}, extensions = {}, siteCountsByArea = {};
  let queueCount = 0;
  const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
  const queue = (s, ordinal, area) => {
    queueCount++;
    bump(siteCountsByArea, area);
    const priority = /UNCLASSIFIED|UNSUPPORTED|OTHER_CALL|CUSTOM_TYPE|SETTING_OTHER|CONSTRAINT_OTHER/.test(area) ? 0 : 1;
    sites.push({ statementOrdinal: ordinal, startLine: s.startLine, endLine: s.endLine, area, priority });
    sites.sort((a, b) => a.priority - b.priority || a.statementOrdinal - b.statementOrdinal);
    if (sites.length > 16) sites.pop();
  };
  const expression = (tokens, kind, s, ordinal) => {
    counts.expressions++; bump(expressionClasses, kind);
    const scan = callInventory(tokens);
    if (onExpression) onExpression({ tokens, kind, statementOrdinal: ordinal,
      startLine: s.startLine, endLine: s.endLine, scan });
    if (scan.castTypeModifierSites) featureCounts.castTypeModifierSites =
      (featureCounts.castTypeModifierSites || 0) + scan.castTypeModifierSites;
    for (const key of Object.keys(calls)) calls[key] += scan.counts[key];
    for (const [key, n] of Object.entries(scan.publicNames)) publicCalls[key] = (publicCalls[key] || 0) + n;
    if (tokens.some((v, i) => symbol(v, ":") && symbol(tokens[i + 1], ":"))) bump(featureCounts, "expressionCasts");
    queue(s, ordinal, kind + (scan.counts.otherQualifiedName || scan.counts.otherUnqualifiedName
      ? "_OTHER_CALL_NAMES_AND_DEPENDENCIES" : "_SEMANTICS_AND_DEPENDENCIES"));
  };
  for (let n = 0; n < parsed.statements.length; n++) {
    const s = parsed.statements[n], t = s.tokens, ordinal = n + 1;
    const find = v => t.findIndex(x => word(x, v));
    const has = v => find(v) >= 0;
    const create = word(t[0], "CREATE"), alter = word(t[0], "ALTER");
    let kind = "UNCLASSIFIED";
    if (create && word(t[1], "TYPE")) {
      const labels = enumShape(t);
      if (labels !== null) { kind = "CREATE_ENUM_TYPE"; counts.enumTypes++; counts.enumLabels += labels; }
      else { kind = "CREATE_OTHER_TYPE"; counts.otherTypes++; queue(s, ordinal, "CUSTOM_TYPE_BEHAVIOR"); }
    } else if (create && word(t[1], "EXTENSION")) {
      kind = "CREATE_EXTENSION"; counts.extensions++;
      const at = word(t[2], "IF") && word(t[3], "NOT") && word(t[4], "EXISTS") ? 5 : 2;
      const ext = id(t[at]) ? name(t[at]) : null;
      if (["plpgsql", "pg_trgm", "pgcrypto", "uuid-ossp"].includes(ext)) bump(extensions, ext);
      else counts.otherExtensions++;
      queue(s, ordinal, "INSTALLED_EXTENSION_CODE_AND_CONFIGURATION");
    } else if (create && (word(t[1], "TABLE") || word(t[1], "UNLOGGED") && word(t[2], "TABLE"))) {
      kind = "CREATE_TABLE"; counts.tables++;
      for (const v of ["INHERITS", "PARTITION", "LIKE", "TABLESPACE", "USING"])
        if (has(v)) { bump(featureCounts, "table" + v); queue(s, ordinal, "TABLE_" + v); }
    } else if (create && word(t[1], "SEQUENCE")) {
      kind = "CREATE_SEQUENCE"; counts.sequences++;
    } else if (create && (word(t[1], "INDEX") || word(t[1], "UNIQUE") && word(t[2], "INDEX"))) {
      kind = "CREATE_INDEX"; counts.indexes++;
      const on = find("ON"), using = find("USING");
      const start = t.findIndex((v, i) => i > Math.max(on, using) && symbol(v, "("));
      const end = endParen(t, start);
      let simple = start >= 0 && end > start, wantId = true, afterNulls = false;
      for (const v of simple ? t.slice(start + 1, end) : []) {
        if (symbol(v, ",")) { if (wantId || afterNulls) simple = false; wantId = true; }
        else if (wantId && id(v)) wantId = false;
        else if (word(v, "ASC") || word(v, "DESC")) {}
        else if (word(v, "NULLS")) afterNulls = true;
        else if (afterNulls && (word(v, "FIRST") || word(v, "LAST"))) afterNulls = false;
        else simple = false;
      }
      simple = simple && !wantId && !afterNulls;
      if (simple) counts.simpleColumnIndexes++;
      else { counts.nonSimpleIndexKeyLists++; expression(start >= 0 && end > start
        ? t.slice(start + 1, end) : t, "INDEX_KEYS_OR_OPERATOR_CLASSES", s, ordinal); }
      const where = find("WHERE");
      if (where >= 0) { counts.indexPredicates++; expression(t.slice(where + 1), "INDEX_PREDICATE", s, ordinal); }
      if (onIndex) onIndex({ statementOrdinal: ordinal, indexOrdinal: counts.indexes,
        startLine: s.startLine, endLine: s.endLine, tokens: t,
        keyTokens: start >= 0 && end > start ? t.slice(start + 1, end) : null,
        simpleKeyList: simple, predicateTokens: where >= 0 ? t.slice(where + 1) : null,
        methodToken: using >= 0 ? t[using + 1] : null });
      if (using >= 0) {
        const method = id(t[using + 1]) ? name(t[using + 1]) : null;
        bump(featureCounts, ["btree", "gin", "gist", "hash", "spgist", "brin"].includes(method)
          ? "indexMethod_" + method : "indexMethod_PRIVATE_OR_UNRECOGNIZED");
      }
      for (const v of ["COLLATE", "WITH", "TABLESPACE", "INCLUDE"])
        if (has(v)) { bump(featureCounts, "index" + v); queue(s, ordinal, "INDEX_" + v); }
      queue(s, ordinal, "INDEX_ACCESS_METHOD_OPERATORS_AND_COLLATIONS");
    } else if (create && [word(t[1], "OR") && word(t[2], "REPLACE") ? 3 : 1]
      .some(i => word(t[i], "FUNCTION") || word(t[i], "PROCEDURE"))) {
      kind = "CREATE_ROUTINE"; counts.routineBodies++;
      const as = find("AS"), body = as >= 0 ? t[as + 1] : null;
      if (body && ["body", "string"].includes(body.kind)) {
        let inner;
        try {
          inner = review.statements(body.value).statements.flatMap(x => x.tokens);
        } catch { bump(featureCounts, "routineBodyLexicallyUnsupported"); queue(s, ordinal, "ROUTINE_BODY_UNSUPPORTED"); }
        if (inner) {
          expression(inner, "ROUTINE_BODY_CALL_SITES", s, ordinal);
          if (inner.some(v => word(v, "EXECUTE") || word(v, "PERFORM"))) bump(featureCounts, "routineExecuteOrPerform");
        }
      } else queue(s, ordinal, "ROUTINE_BODY_UNSUPPORTED");
    } else if (create && (word(t[1], "TRIGGER") || word(t[1], "CONSTRAINT") && word(t[2], "TRIGGER"))) {
      kind = "CREATE_TRIGGER"; queue(s, ordinal, "TRIGGER_TIMING_EVENTS_TABLE_AND_EXECUTION_CONTEXT");
    } else if (create && word(t[1], "SCHEMA")) kind = "CREATE_SCHEMA";
    else if (alter && word(t[t.length - 3], "OWNER") && word(t[t.length - 2], "TO") &&
      id(t[t.length - 1])) { kind = "ALTER_OWNER"; counts.ownershipStatements++; }
    else if (alter && word(t[1], "SEQUENCE") && has("OWNED")) kind = "ALTER_SEQUENCE_OWNED_BY";
    else if (alter && word(t[1], "TABLE") && has("COLUMN") &&
      t.some((v, i) => generatedAs(t, i) >= 0 && word(t[generatedAs(t, i) + 1], "IDENTITY")))
      kind = "ALTER_COLUMN_IDENTITY";
    else if (alter && word(t[1], "TABLE") && has("DEFAULT") && has("COLUMN")) kind = "ALTER_COLUMN_DEFAULT";
    else if (alter && word(t[1], "TABLE") && has("CONSTRAINT") && has("ADD")) {
      if (has("CHECK")) kind = "ADD_CHECK_CONSTRAINT";
      else if (has("FOREIGN") && has("KEY")) { kind = "ADD_FOREIGN_KEY"; counts.foreignKeys++; }
      else if (has("PRIMARY") || has("UNIQUE")) { kind = "ADD_PRIMARY_OR_UNIQUE"; counts.primaryOrUniqueConstraints++; }
      else { kind = "ADD_OTHER_CONSTRAINT"; counts.otherConstraints++; queue(s, ordinal, "CONSTRAINT_OTHER"); }
      queue(s, ordinal, "CONSTRAINT_TYPES_OPERATORS_AND_REFERENCED_OBJECTS");
    } else if (word(t[0], "SET")) {
      kind = "SESSION_SET";
      const setting = id(t[1]) ? name(t[1]) : null;
      if (SESSION_SETTINGS.has(setting)) bump(settings, setting);
      else { counts.unknownSessionSettings++; queue(s, ordinal, "SESSION_SETTING_OTHER"); }
      queue(s, ordinal, "SESSION_SETTING_VALUES_AND_EFFECTS");
    } else if (word(t[0], "SELECT")) {
      kind = "TOP_LEVEL_SELECT"; expression(t.slice(1), "TOP_LEVEL_SELECT", s, ordinal);
    } else if (word(t[0], "COMMENT")) kind = "COMMENT_METADATA";
    else if (word(t[0], "GRANT") || word(t[0], "REVOKE")) {
      kind = "GRANT_OR_REVOKE"; counts.grantRevokeStatements++; queue(s, ordinal, "AUTHORIZATION_METADATA");
    }
    if (["CREATE_TABLE", "ALTER_COLUMN_DEFAULT", "ALTER_COLUMN_IDENTITY", "ADD_CHECK_CONSTRAINT", "ADD_OTHER_CONSTRAINT"].includes(kind)) {
      const extracted = expressionSpans(t, { table: kind === "CREATE_TABLE",
        defaults: kind === "CREATE_TABLE" || kind === "ALTER_COLUMN_DEFAULT",
        generated: kind === "CREATE_TABLE" || kind === "ALTER_COLUMN_IDENTITY" });
      counts.identityClauses += extracted.identities;
      counts.unsupportedExpressionBoundaries += extracted.unsupported;
      if (extracted.identities) queue(s, ordinal, "IDENTITY_SEQUENCE_CONFIGURATION_AND_DEPENDENCIES");
      if (extracted.unsupported) queue(s, ordinal, "EXPRESSION_BOUNDARY_UNSUPPORTED");
      for (const span of extracted.spans) {
        if (span.kind === "COLUMN_DEFAULT") counts.defaults++;
        else if (span.kind === "CHECK_CONSTRAINT") counts.checks++;
        else if (span.kind === "GENERATED_COLUMN_EXPRESSION") counts.generatedExpressions++;
        expression(span.tokens, span.kind, s, ordinal);
      }
    }
    if (kind === "UNCLASSIFIED") { counts.unclassifiedStatements++; queue(s, ordinal, "STATEMENT_UNCLASSIFIED"); }
    bump(classes, kind);
  }
  const routines = routinePolicy.analyze(text);
  return { status: "CONSOLIDATED_STRUCTURAL_INVENTORY_OBSERVED",
    scope: "LEXICAL_SHAPES_AND_CALL_SITES_NOT_SQL_SEMANTICS_OR_ENVIRONMENTAL_VERIFICATION",
    countingBasis: "BOUNDED_EXPRESSION_SPANS_CALL_LIKE_MATCHES_NOT_RESOLVED_OR_DISTINCT_FUNCTIONS",
    statementCount: parsed.statements.length, accountedStatementCount: Object.values(classes).reduce((a, b) => a + b, 0),
    statementClasses: classes, objectAndExpressionCounts: counts, expressionClasses,
    publicExtensionIdentifiers: extensions, publicSessionSettingNames: settings,
    callSiteClasses: calls, publicFunctionNameCounts: publicCalls, structuralFeatures: featureCounts,
    routineAndTriggerSummary: { routines: routines.routineCount, triggers: routines.triggerCount,
      originalUnmatchedRoutines: routines.unmatchedRoutineCount,
      unresolvedTriggerTargets: routines.unresolvedTriggerTargetCount,
      triggersWithWhenExpressions: routines.triggersWithWhenExpressions },
    reviewQueue: { siteCount: queueCount, siteCountsByArea, sampleLimit: 16,
      sample: sites.map(({ priority, ...site }) => site), omittedSiteCount: Math.max(0, queueCount - sites.length) },
    unresolved: ["ROUTINE_LOOKUP_AND_INVOCATION_CONTEXT", "EXPRESSION_TYPES_CASTS_OPERATORS_AND_DEPENDENCIES",
      "INDEX_ACCESS_METHODS_COLLATIONS_AND_OPERATOR_CLASSES", "EXTENSION_INSTALLED_CODE",
      "OWNERSHIP_PRIVILEGES_AND_SESSION_EFFECTS", "TRIGGER_EVENTS_AND_REFERENCED_OBJECT_BEHAVIOR"],
    unknownNamesLiteralsBodiesAndDigestsReturned: false,
    semanticCoverage: "INCOMPLETE_ALL_SHAPE_MATCHES_STILL_REQUIRE_SEMANTIC_REVIEW",
    databaseAccess: "NONE", sqlExecuted: false, localFilesWritten: false,
    restoreApproval: "NOT_GRANTED", acceptedRecovery: "NOT_VERIFIED" };
}
module.exports = { analyze, callInventory, enumShape, expressionEnd, endParen, expressionSpans };
