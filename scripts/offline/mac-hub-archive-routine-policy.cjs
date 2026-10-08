"use strict";
const { statements } = require("./mac-hub-archive-review.cjs");
const word = (t, value) => t?.kind === "word" && t.value.toUpperCase() === value;
const identifier = t => t && ["word", "identifier"].includes(t.kind);
const value = t => t.kind === "identifier" ? t.value : t.value.toLowerCase();
function qualified(tokens, i) {
  if (!identifier(tokens[i]) || tokens[i + 1]?.value !== "." || !identifier(tokens[i + 2])) return null;
  return JSON.stringify([value(tokens[i]), value(tokens[i + 2])]);
}
function bodyPolicy(body) {
  let tokens;
  try {
    tokens = statements(body).statements.flatMap(s => [...s.tokens, { kind: "symbol", value: ";" }]);
  } catch { return "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED"; }
  const is = (i, v) => word(tokens[i], v), symbol = (i, v) => tokens[i]?.kind === "symbol" && tokens[i].value === v;
  if (!is(0, "BEGIN")) return "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED";
  if (is(1, "RAISE") && is(2, "EXCEPTION") && ["string", "escapedString"].includes(tokens[3]?.kind)) {
    let i = 4;
    // A literal message and optional trigger-context scalar reads only.
    while (symbol(i, ",") && (is(i + 1, "TG_TABLE_NAME") || is(i + 1, "TG_OP"))) i += 2;
    if (symbol(i, ";") && is(i + 1, "END") && symbol(i + 2, ";") && tokens.length === i + 3)
      return "RAISE_EXCEPTION_ONLY";
  }
  if (is(1, "RETURN") && (is(2, "NEW") || is(2, "OLD")) && symbol(3, ";") &&
      is(4, "END") && symbol(5, ";") && tokens.length === 6) return "RETURN_TRIGGER_ROW_ONLY";
  // Bounded timestamp assignment, not a general PL/pgSQL evaluator. Column
  // identity stays private; only built-in now()/CURRENT_TIMESTAMP are accepted.
  if (is(1, "NEW") && symbol(2, ".") && identifier(tokens[3])) {
    let i = 4;
    if (symbol(i, ":") && symbol(i + 1, "=")) i += 2;
    else if (symbol(i, "=")) i++;
    else return "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED";
    if (is(i, "CURRENT_TIMESTAMP")) i++;
    else {
      if (!is(i, "PG_CATALOG") || !symbol(i + 1, ".")) return "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED";
      i += 2;
      if (!is(i, "NOW") || !symbol(i + 1, "(") || !symbol(i + 2, ")"))
        return "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED";
      i += 3;
    }
    if (symbol(i, ";") && is(i + 1, "RETURN") && is(i + 2, "NEW") && symbol(i + 3, ";") &&
        is(i + 4, "END") && symbol(i + 5, ";") && tokens.length === i + 6)
      return "TRIGGER_ROW_TIMESTAMP_ASSIGNMENT_ONLY";
  }
  return "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED";
}
function analyze(text) {
  const parsed = statements(text).statements, privateRoutines = [], routines = [], triggers = [];
  for (const s of parsed) {
    const t = s.tokens;
    if (!word(t[0], "CREATE")) continue;
    const k = word(t[1], "OR") && word(t[2], "REPLACE") ? 3 : 1;
    if (!word(t[k], "FUNCTION") && !word(t[k], "PROCEDURE")) continue;
    const key = qualified(t, k + 1), zeroArgs = t[k + 4]?.value === "(" && t[k + 5]?.value === ")";
    const as = t.findIndex(x => word(x, "AS")), body = as >= 0 ? t[as + 1] : null;
    const language = t.findIndex(x => word(x, "LANGUAGE"));
    const plpgsql = language >= 0 && identifier(t[language + 1]) && value(t[language + 1]) === "plpgsql";
    const returnsTrigger = word(t[k + 6], "RETURNS") && word(t[k + 7], "TRIGGER");
    const tail = t.slice(k + 6).map(x => x === body ? "BODY" :
      x.kind === "word" ? x.value.toUpperCase() : x.kind === "symbol" ? x.value : "UNSUPPORTED").join(" ");
    const atom = "(?:LANGUAGE PLPGSQL|VOLATILE|SECURITY INVOKER|PARALLEL UNSAFE|COST 1 0 0)";
    const supportedHeader = Boolean(key && zeroArgs && word(t[k], "FUNCTION") && returnsTrigger && plpgsql &&
      new RegExp(`^RETURNS TRIGGER (?:${atom} )*AS BODY(?: ${atom})*$`).test(tail));
    const classification = body && ["body", "string"].includes(body.kind)
      ? bodyPolicy(body.value) : "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED";
    const row = { ordinal: routines.length + 1, startLine: s.startLine, endLine: s.endLine,
      zeroArgumentTriggerFunction: Boolean(key && zeroArgs && returnsTrigger),
      languagePlpgsql: plpgsql, headerMatchesRestrictedInvokerPolicy: supportedHeader,
      bodyPolicyClass: classification,
      restrictedRoutinePolicyMatched: supportedHeader && classification !== "UNCLASSIFIED_PRIVATE_REVIEW_REQUIRED",
      dependenciesSearchPathACLsAndRestoreApproval: "NOT_ESTABLISHED_BY_CLASSIFICATION" };
    routines.push(row); privateRoutines.push({ key, row });
  }
  for (const s of parsed) {
    const t = s.tokens;
    if (!word(t[0], "CREATE") || !(word(t[1], "TRIGGER") || word(t[1], "CONSTRAINT") && word(t[2], "TRIGGER"))) continue;
    const execute = t.findIndex(x => word(x, "EXECUTE"));
    const key = execute >= 0 && (word(t[execute + 1], "FUNCTION") || word(t[execute + 1], "PROCEDURE"))
      ? qualified(t, execute + 2) : null;
    const zeroArgs = Boolean(key && t[execute + 5]?.value === "(" && t[execute + 6]?.value === ")" && t.length === execute + 7);
    const candidates = key ? privateRoutines.filter(r => r.key === key) : [];
    const target = zeroArgs && candidates.length === 1 ? candidates[0].row : null;
    const when = t.some(x => word(x, "WHEN"));
    triggers.push({ ordinal: triggers.length + 1, startLine: s.startLine, endLine: s.endLine,
      zeroArgumentRoutineCall: zeroArgs, routineOrdinal: target?.ordinal ?? null,
      targetRestrictedRoutinePolicyMatched: target?.restrictedRoutinePolicyMatched === true,
      whenExpressionRequiresPrivateReview: when,
      triggerTableTimingEventsAndFullBehavior: "NOT_APPROVED_BY_BINDING_CLASSIFICATION" });
  }
  return { policyScope: "FINITE_ROUTINE_BODY_AND_HEADER_CLASSES_PLUS_LOCAL_TRIGGER_TARGET_LINKS",
    routines, triggers, routineCount: routines.length, triggerCount: triggers.length,
    unmatchedRoutineCount: routines.filter(r => !r.restrictedRoutinePolicyMatched).length,
    unresolvedTriggerTargetCount: triggers.filter(r => r.routineOrdinal === null).length,
    triggersWithWhenExpressions: triggers.filter(r => r.whenExpressionRequiresPrivateReview).length,
    privateNamesLiteralsAndUnknownBodyDigestsReturned: false,
    applicationOrArchiveSafety: "NOT_ESTABLISHED", restoreApproval: "NOT_GRANTED",
    fullExecutableSchemaReview: "INCOMPLETE_TYPES_DEFAULTS_INDEX_EXPRESSIONS_CONSTRAINTS_AND_OTHER_BEHAVIOR" };
}
module.exports = { analyze, bodyPolicy };
