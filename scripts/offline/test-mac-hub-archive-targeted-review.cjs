"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const base=require("./mac-hub-archive-consolidated-review.cjs");
const targeted=require("./mac-hub-archive-targeted-review.cjs");
const run=sql=>{
  const expected=targeted.observedCounts(base.analyze(sql));
  const r=targeted.analyze(sql,{expectedInventory:expected});
  assert.equal(r.baselineAlignment,"MATCHES_PREVIOUS_REPORTED_COUNTS");
  assert.equal(r.databaseAccess,"NONE");assert.equal(r.sqlExecuted,false);
  assert.equal(r.localFilesWritten,false);assert.equal(r.acceptedRecovery,"NOT_VERIFIED");
  assert.equal(r.restoreApproval,"NOT_GRANTED");assert.equal(r.semanticApproval,"NOT_ESTABLISHED");
  return r;
};
test("observers preserve the corrected inventory and visit the same bounded spans",()=>{
  const sql="CREATE TABLE private_t (a int,b int GENERATED ALWAYS AS (a+1) STORED,c text DEFAULT encode('private','hex')); CREATE INDEX private_i ON private_t USING gin(c gin_trgm_ops) WHERE c IS NOT NULL;";
  const spans=[],indexes=[];
  const actual=base.analyze(sql,{onExpression:x=>spans.push(x),onIndex:x=>indexes.push(x)});
  assert.deepEqual(actual,base.analyze(sql));
  assert.equal(spans.length,actual.objectAndExpressionCounts.expressions);
  assert.equal(indexes.length,actual.objectAndExpressionCounts.indexes);
});
test("observer errors propagate from routine bodies instead of becoming a lexical-support result",()=>{
  const sentinel=Object.assign(Error("sentinel"),{code:"SYNTHETIC_OBSERVER_ERROR"});
  assert.throws(()=>base.analyze("CREATE FUNCTION public.private_fn() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.x:=now(); RETURN NEW; END;$$;",
    {onExpression:()=>{throw sentinel;}}),e=>e===sentinel);
});
test("extra public spellings are candidates only and known baseline names stay outside targeted groups",()=>{
  const r=run("SELECT encode('private bytes','hex'),random(),now(),text('private'),x AND (true);");
  assert.equal(r.otherCallLikeOccurrences,4);
  assert.equal(r.categoryCounts.PUBLIC_POSTGRES_NAME_CANDIDATE,2);
  assert.equal(r.categoryCounts.PUBLIC_TYPE_CONVERSION_NAME_CANDIDATE,1);
  assert.equal(r.categoryCounts.SQL_WORD_PATTERN_CANDIDATE,1);
  assert.equal(r.publicSpellingCounts.now,undefined);
  assert(!JSON.stringify(r).includes("private bytes"));
});
test("unknown callee names are grouped locally without returning names, literals or their digests",()=>{
  const r=run("SELECT private_one('PRIVATE_PAYLOAD'),private_one('PRIVATE_TWO'),private_schema.private_two();");
  assert.equal(r.otherCallLikeOccurrences,3);
  assert.equal(r.callGroups.count,2);
  assert.equal(r.callGroups.sample[0].occurrences,2);
  assert.equal(r.callGroups.sample[1].qualification,"OTHER_QUALIFIED");
  assert(!JSON.stringify(r).includes("private_one"));
  assert(!JSON.stringify(r).includes("private_schema"));
  assert(!JSON.stringify(r).includes("PRIVATE_PAYLOAD"));
  assert(!/[a-f0-9]{64}/.test(JSON.stringify(r)));
});
test("quoted identifier casing and qualification remain distinct private groups",()=>{
  const r=run('SELECT private_fn(),"private_fn"(),"Private_FN"(),private_schema.private_fn();');
  assert.equal(r.callGroups.count,3);
  assert.equal(r.callGroups.sample[0].occurrences,2);
});
test("quoted functions and SQL word forms never gain a shared syntax approval",()=>{
  const r=run('SELECT "and"(), x AND (true);');
  assert.equal(r.callGroups.count,1);
  assert.equal(r.callGroups.sample[0].category,"MIXED_SYNTAX_NAME_REQUIRES_REVIEW");
  assert.equal(r.callGroups.sample[0].publicSpelling,undefined);
});
test("cast modifiers stay excluded but private calls within type-like syntax stay visible",()=>{
  const r=run("SELECT CAST('private' AS varchar(20)),CAST(1 AS private_type(private_call()));");
  assert.equal(r.otherCallLikeOccurrences,2);
  assert.equal(r.callGroups.count,2);
  assert.equal(r.publicSpellingCounts.varchar,undefined);
});
test("GIN operator classes are inventoried as dependencies, not function calls",()=>{
  const r=run("CREATE INDEX private_i ON private_t USING gin (private_col gin_trgm_ops);");
  assert.equal(r.nonSimpleIndexKeys.count,1);
  assert.equal(r.otherCallLikeOccurrences,0);
  const row=r.nonSimpleIndexKeys.sample[0];
  assert.equal(row.methodPublicSpelling,"gin");
  assert.equal(row.keyShapeCounts.COLUMN_REFERENCE_KEY,1);
  assert.equal(row.operatorClassSpellingCounts.gin_trgm_ops,1);
  assert.equal(row.operatorClassQualificationCounts.UNQUALIFIED,1);
  assert.equal(row.unsupportedKeySuffixes,0);
  assert(!JSON.stringify(r).includes("private_col"));
});
test("expression, collation and private operator-class parameters stay private and unapproved",()=>{
  const r=run('CREATE INDEX private_i ON private_t USING btree ((private_call(a)) COLLATE "private_collation" private_schema.private_ops(parameter=42) DESC NULLS LAST);');
  const row=r.nonSimpleIndexKeys.sample[0];
  assert.equal(row.keyShapeCounts.EXPRESSION_OR_CALL_LIKE_KEY,1);
  assert.equal(row.collationClauseCount,1);
  assert.equal(row.operatorClassSpellingCounts.PRIVATE_OR_UNLISTED,1);
  assert.equal(row.operatorClassParameterClauses,1);
  assert.equal(row.unsupportedKeySuffixes,0);
  for(const value of ["private_call","private_collation","private_schema","private_ops","parameter"])assert(!JSON.stringify(r).includes(value));
});
test("unrecognized key suffixes remain explicit without exposing SQL",()=>{
  const r=run("CREATE INDEX private_i ON private_t USING btree (a + private_b);");
  assert(r.nonSimpleIndexKeys.sample[0].unsupportedKeySuffixes>0);
  assert(!JSON.stringify(r).includes("private_b"));
});
test("partial-index patterns group safely without inferring boolean semantics",()=>{
  const r=run("CREATE INDEX private_i ON private_t(a) WHERE private_col IS NOT NULL; CREATE INDEX private_j ON private_t(b) WHERE another_col IS NOT NULL; CREATE INDEX private_k ON private_t(c) WHERE private_check(c) = 'PRIVATE_VALUE'::text;");
  assert.equal(r.partialIndexPredicates.count,3);
  assert.equal(r.partialIndexPredicates.patternGroupCount,2);
  assert.equal(r.partialIndexPredicates.featureCounts.IS_NOT_NULL_WORDS,2);
  assert.equal(r.partialIndexPredicates.sample[0].occurrences,2);
  assert.equal(r.contextCounts.INDEX_PREDICATE,1);
  assert(!JSON.stringify(r).includes("PRIVATE_VALUE"));
});
test("call groups, index lists and predicate groups have visible sample limits",()=>{
  const sql=Array.from({length:20},(_,i)=>`SELECT private_${i}(); CREATE INDEX private_i${i} ON private_t USING gin(a private_ops);`).join("\n");
  const r=run(sql);
  assert.equal(r.callGroups.count,20);
  assert.equal(r.callGroups.sample.length,12);
  assert.equal(r.callGroups.omittedGroups,8);
  assert.equal(r.nonSimpleIndexKeys.count,20);
  assert.equal(r.nonSimpleIndexKeys.sample.length,12);
  assert.equal(r.nonSimpleIndexKeys.omittedIndexes,8);
});
test("reported baseline mismatches stop instead of returning a supposedly aligned report",()=>{
  const sql="SELECT private_call();";
  const expected=targeted.observedCounts(base.analyze(sql));
  for(const key of ["statementCount","expressions","nonSimpleIndexes","indexPredicates","unmatchedRoutines"]){
    assert.throws(()=>targeted.analyze(sql,{expectedInventory:{...expected,[key]:expected[key]+1}}),e=>e.code==="TARGETED_INVENTORY_ALIGNMENT_FAILED");
  }
  assert.throws(()=>targeted.analyze(sql,{expectedInventory:{...expected,callSiteClasses:{...expected.callSiteClasses,otherUnqualifiedName:2}}}),
    e=>e.code==="TARGETED_INVENTORY_ALIGNMENT_FAILED");
});
test("malformed expectations and unsupported lexical inputs cannot silently pass",()=>{
  assert.throws(()=>targeted.analyze("SELECT 1;",{expectedInventory:{}}),e=>e.code==="TARGETED_INVENTORY_ALIGNMENT_FAILED");
  assert.throws(()=>targeted.analyze("SELECT 'private"),e=>e.code==="ARCHIVE_SCHEMA_LEXICALLY_UNSUPPORTED");
});
