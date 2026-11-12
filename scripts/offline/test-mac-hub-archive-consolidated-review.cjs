"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const review=require("./mac-hub-archive-review.cjs");
const consolidated=require("./mac-hub-archive-consolidated-review.cjs");
const run=text=>{
  const r=consolidated.analyze(text);
  assert.equal(r.statementCount,r.accountedStatementCount);
  assert.equal(r.restoreApproval,"NOT_GRANTED");
  assert.equal(r.acceptedRecovery,"NOT_VERIFIED");
  assert.equal(r.databaseAccess,"NONE");
  assert.equal(r.sqlExecuted,false);
  assert.equal(r.localFilesWritten,false);
  return r;
};
test("every statement belongs to exactly one primary class, including unknown statements",()=>{
  const r=run("CREATE TYPE public.private_enum AS ENUM ('private one', 'private two'); CREATE DOMAIN public.private_domain AS text; VACUUM;");
  assert.equal(r.objectAndExpressionCounts.enumTypes,1);
  assert.equal(r.objectAndExpressionCounts.enumLabels,2);
  assert.equal(r.objectAndExpressionCounts.otherTypes,0);
  assert.equal(r.objectAndExpressionCounts.unclassifiedStatements,2);
  assert.equal(r.statementCount,3);
});
test("non-enum type constructors and quoted non-enum schemas stay explicit",()=>{
  const r=run("CREATE TYPE public.private_type AS RANGE (subtype=integer); CREATE TYPE \"secret_schema\".\"secret_type\" AS ENUM ('secret');");
  assert.equal(r.objectAndExpressionCounts.otherTypes,1);
  assert.equal(r.objectAndExpressionCounts.enumTypes,1);
  assert(!JSON.stringify(r).includes("secret"));
});
test("enum literal SQL/comment/function text never becomes executable syntax",()=>{
  const r=run("CREATE TYPE public.private_type AS ENUM ('x; SELECT secret();', 'RAISE EXCEPTION private;');");
  assert.equal(r.statementCount,1);
  assert.equal(r.objectAndExpressionCounts.expressions,0);
  assert(!JSON.stringify(r).includes("secret"));
});
test("extension names are public-allowlisted without approving installed extension behavior",()=>{
  const r=run("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public; CREATE EXTENSION private_ext;");
  assert.deepEqual(r.publicExtensionIdentifiers,{pg_trgm:1});
  assert.equal(r.objectAndExpressionCounts.otherExtensions,1);
  assert(!JSON.stringify(r).includes("private_ext"));
  assert(r.unresolved.includes("EXTENSION_INSTALLED_CODE"));
});
test("inline and ALTER column defaults, null literals, casts and nested calls are inventoried",()=>{
  const r=run("CREATE TABLE public.private_table (a text DEFAULT NULL NOT NULL,b timestamptz DEFAULT now(),c text DEFAULT lower('PRIVATE')); ALTER TABLE public.private_table ALTER COLUMN id SET DEFAULT pg_catalog.nextval('private_seq'::regclass);");
  assert.equal(r.objectAndExpressionCounts.defaults,4);
  assert.equal(r.publicFunctionNameCounts.now,1);
  assert.equal(r.publicFunctionNameCounts.lower,1);
  assert.equal(r.publicFunctionNameCounts.nextval,1);
  assert.equal(r.callSiteClasses.unqualifiedKnownName,2);
  assert.equal(r.callSiteClasses.explicitPgCatalogKnownName,1);
  assert(!JSON.stringify(r).includes("private_seq"));
});
test("CASE and array default expressions do not truncate at internal commas or NULL",()=>{
  const t=review.statements("CREATE TABLE t (a int[] DEFAULT ARRAY[1,2],b text DEFAULT CASE WHEN true THEN NULL ELSE private_call() END NOT NULL);").statements[0].tokens;
  const starts=t.flatMap((v,i)=>v.kind==="word"&&v.value==="DEFAULT"?[i+1]:[]);
  const first=t.slice(starts[0],consolidated.expressionEnd(t,starts[0],["NOT","NULL"]));
  assert.equal(first.filter(v=>v.value===",").length,1);
  const second=t.slice(starts[1],consolidated.expressionEnd(t,starts[1],["NOT","NULL"]));
  assert(second.some(v=>v.value==="private_call"));
  assert.equal(second.at(-1).value,"END");
});
test("generated and check expressions plus PK, unique and FK constraints stay review-required",()=>{
  const r=run("CREATE TABLE private_t (a int,b int GENERATED ALWAYS AS (a+1) STORED,CHECK(a > private_check())); ALTER TABLE private_t ADD CONSTRAINT private_pk PRIMARY KEY(a); ALTER TABLE private_t ADD CONSTRAINT private_fk FOREIGN KEY(a) REFERENCES other_t(a);");
  assert.equal(r.objectAndExpressionCounts.generatedExpressions,1);
  assert.equal(r.objectAndExpressionCounts.checks,1);
  assert.equal(r.objectAndExpressionCounts.primaryOrUniqueConstraints,1);
  assert.equal(r.objectAndExpressionCounts.foreignKeys,1);
  assert(r.callSiteClasses.otherUnqualifiedName>=1);
  assert(!JSON.stringify(r).includes("private_check"));
});
test("simple index keys are distinguished from expressions, opclasses and partial predicates",()=>{
  const r=run("CREATE INDEX private_a ON public.private_t USING btree (a DESC NULLS LAST,b); CREATE INDEX private_b ON public.private_t USING btree (lower(a)) WHERE a IS NOT NULL; CREATE INDEX private_c ON public.private_t USING gin (a gin_trgm_ops);");
  assert.equal(r.objectAndExpressionCounts.indexes,3);
  assert.equal(r.objectAndExpressionCounts.simpleColumnIndexes,1);
  assert.equal(r.objectAndExpressionCounts.nonSimpleIndexKeyLists,2);
  assert.equal(r.objectAndExpressionCounts.indexPredicates,1);
  assert.equal(r.structuralFeatures.indexMethod_btree,2);
  assert.equal(r.structuralFeatures.indexMethod_gin,1);
});
test("CREATE TRIGGER EXECUTE FUNCTION is never miscounted as a function definition",()=>{
  const r=run("CREATE FUNCTION public.private_f() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.private_col:=now(); RETURN NEW; END;$$; CREATE TRIGGER private_tr BEFORE UPDATE ON public.private_t FOR EACH ROW EXECUTE FUNCTION public.private_f();");
  assert.equal(r.objectAndExpressionCounts.routineBodies,1);
  assert.equal(r.statementClasses.CREATE_TRIGGER,1);
  assert.equal(r.routineAndTriggerSummary.triggers,1);
  assert.equal(r.routineAndTriggerSummary.originalUnmatchedRoutines,1);
  assert.equal(r.publicFunctionNameCounts.now,1);
});
test("opaque literal/comment text cannot introduce extra statements or calls",()=>{
  const r=run("COMMENT ON TABLE private_t IS 'SELECT private_call();'; /* SELECT evil(); */ CREATE TABLE private_t (a text DEFAULT 'SELECT unknown();');");
  assert.equal(r.statementCount,2);
  assert.equal(Object.keys(r.publicFunctionNameCounts).length,0);
  assert.equal(r.callSiteClasses.otherUnqualifiedName,0);
});
test("top-level SELECT is always inspected, never run or silently approved",()=>{
  const r=run("SELECT pg_catalog.set_config('search_path','',false); SELECT private_schema.private_call();");
  assert.equal(r.callSiteClasses.explicitPgCatalogKnownName,1);
  assert.equal(r.callSiteClasses.otherQualifiedName,1);
  assert.equal(r.expressionClasses.TOP_LEVEL_SELECT,2);
});
test("known-name call classification does not establish lookup, including explicit overloads",()=>{
  const t=review.statements("SELECT now(), pg_catalog.now(), private_schema.now(), database_name.private_schema.private_call();").statements[0].tokens;
  const r=consolidated.callInventory(t);
  assert.deepEqual(r.counts,{explicitPgCatalogKnownName:1,unqualifiedKnownName:1,otherQualifiedName:2,otherUnqualifiedName:0});
  assert.deepEqual(r.publicNames,{now:3});
  const full=run("SELECT pg_catalog.now();");
  assert(full.unresolved.includes("ROUTINE_LOOKUP_AND_INVOCATION_CONTEXT"));
});
test("session-setting identifiers are allowlisted and values are never returned",()=>{
  const r=run("SET statement_timeout=0; SET default_tablespace='private_storage'; SET private_setting='private_value'; SET ROLE private_role;");
  assert.equal(r.objectAndExpressionCounts.unknownSessionSettings,2);
  assert.deepEqual(r.publicSessionSettingNames,{statement_timeout:1,default_tablespace:1});
  assert(!JSON.stringify(r).includes("private_"));
});
test("ownership and grant metadata stay explicit without returning role names",()=>{
  const r=run("ALTER TABLE public.private_t OWNER TO private_role; ALTER SEQUENCE public.private_seq OWNED BY public.private_t.id; GRANT SELECT ON private_t TO private_role;");
  assert.equal(r.objectAndExpressionCounts.ownershipStatements,1);
  assert.equal(r.statementClasses.ALTER_SEQUENCE_OWNED_BY,1);
  assert.equal(r.objectAndExpressionCounts.grantRevokeStatements,1);
  assert(!JSON.stringify(r).includes("private_role"));
});
test("OWNER column does not turn an ADD CHECK into an ownership statement",()=>{
  const r=run("ALTER TABLE private_t ADD CONSTRAINT private_c CHECK(owner > 0);");
  assert.equal(r.statementClasses.ADD_CHECK_CONSTRAINT,1);
  assert.equal(r.objectAndExpressionCounts.ownershipStatements,0);
});
test("review samples are bounded and omitted counts remain visible",()=>{
  const r=run(Array.from({length:40},()=> "SELECT private_call();").join("\n"));
  assert.equal(r.reviewQueue.siteCount,40);
  assert.equal(r.reviewQueue.sample.length,16);
  assert.equal(r.reviewQueue.omittedSiteCount,24);
  assert(!JSON.stringify(r).includes("private_call"));
});
test("unsupported SQL lexical syntax fails closed without returning private errors",()=>{
  assert.throws(()=>consolidated.analyze("SELECT 'unterminated"),e=>e.code==="ARCHIVE_SCHEMA_LEXICALLY_UNSUPPORTED");
  assert.throws(()=>consolidated.analyze("\\! private_command\n"),e=>e.code==="ARCHIVE_SCHEMA_METACOMMAND_UNSUPPORTED");
});
test("all recognized structural shapes still leave semantic review incomplete",()=>{
  const r=run("CREATE SCHEMA public; CREATE SEQUENCE public.private_s AS bigint; CREATE TYPE public.private_e AS ENUM ('private');");
  assert.equal(r.objectAndExpressionCounts.unclassifiedStatements,0);
  assert.match(r.semanticCoverage,/INCOMPLETE/);
  assert.equal(r.unknownNamesLiteralsBodiesAndDigestsReturned,false);
});
test("generated expression ends at its own closing parenthesis, not the end of the table",()=>{
  const r=run("CREATE TABLE private_t (a int,b int GENERATED ALWAYS AS (a+1) STORED,note varchar(20),stamp timestamp DEFAULT now());");
  assert.equal(r.objectAndExpressionCounts.generatedExpressions,1);
  assert.equal(r.objectAndExpressionCounts.defaults,1);
  assert.equal(r.objectAndExpressionCounts.identityClauses,0);
  assert.equal(r.publicFunctionNameCounts.now,1);
  assert.equal(r.callSiteClasses.otherUnqualifiedName,0);
});
test("identity clauses are not generated expressions or DEFAULT expressions",()=>{
  for(const clause of ["GENERATED BY DEFAULT AS IDENTITY","GENERATED ALWAYS AS IDENTITY (START WITH 1 INCREMENT BY 1)"]){
    const r=run(`CREATE TABLE private_t (id bigint ${clause},note varchar(20),stamp timestamp DEFAULT now());`);
    assert.equal(r.objectAndExpressionCounts.identityClauses,1);
    assert.equal(r.objectAndExpressionCounts.generatedExpressions,0);
    assert.equal(r.objectAndExpressionCounts.defaults,1);
    assert.equal(r.publicFunctionNameCounts.now,1);
    assert.equal(r.callSiteClasses.otherUnqualifiedName,0);
    assert(r.reviewQueue.siteCountsByArea.IDENTITY_SEQUENCE_CONFIGURATION_AND_DEPENDENCIES);
  }
});
test("ALTER ADD GENERATED identity statements are classified independently of SET DEFAULT",()=>{
  const r=run("ALTER TABLE ONLY private_t ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (SEQUENCE NAME private_seq START WITH 1); ALTER TABLE private_t ALTER COLUMN id2 ADD GENERATED ALWAYS AS IDENTITY; ALTER TABLE private_t ALTER COLUMN stamp SET DEFAULT now();");
  assert.equal(r.statementClasses.ALTER_COLUMN_IDENTITY,2);
  assert.equal(r.statementClasses.ALTER_COLUMN_DEFAULT,1);
  assert.equal(r.objectAndExpressionCounts.identityClauses,2);
  assert.equal(r.objectAndExpressionCounts.defaults,1);
  assert.equal(r.publicFunctionNameCounts.now,1);
});
test("numeric cast type modifiers are not counted as function invocations",()=>{
  const r=run("CREATE TABLE private_t (a numeric DEFAULT 1::numeric(10,2),b text DEFAULT CAST(lower('PRIVATE') AS character varying(20)),c text DEFAULT CAST('PRIVATE' AS private_schema.private_type(9)));");
  assert.equal(r.structuralFeatures.castTypeModifierSites,3);
  assert.equal(r.publicFunctionNameCounts.lower,1);
  assert.equal(r.callSiteClasses.otherUnqualifiedName,0);
  assert.equal(r.callSiteClasses.otherQualifiedName,0);
  assert(r.unresolved.includes("EXPRESSION_TYPES_CASTS_OPERATORS_AND_DEPENDENCIES"));
  assert(!JSON.stringify(r).includes("PRIVATE"));
  assert(!JSON.stringify(r).includes("private_schema"));
});
test("function-like casts and unknown calls are not hidden by type modifier filtering",()=>{
  const r=run("SELECT numeric(10),private_schema.private_call(),CAST(1 AS private_type(private_call()));");
  assert.equal(r.callSiteClasses.otherQualifiedName,1);
  assert.equal(r.callSiteClasses.otherUnqualifiedName,3);
  assert.equal(r.structuralFeatures.castTypeModifierSites,undefined);
});
test("separate generated, default and check spans do not double-count calls",()=>{
  const r=run("CREATE TABLE private_t (a int,b int GENERATED ALWAYS AS (private_one(a)) STORED,c int GENERATED ALWAYS AS (private_two(a)) STORED,stamp timestamp DEFAULT now(),note varchar(20),CHECK(private_check(a)));");
  assert.equal(r.objectAndExpressionCounts.generatedExpressions,2);
  assert.equal(r.objectAndExpressionCounts.checks,1);
  assert.equal(r.objectAndExpressionCounts.defaults,1);
  assert.equal(r.callSiteClasses.otherUnqualifiedName,3);
  assert.equal(r.publicFunctionNameCounts.now,1);
  assert(!JSON.stringify(r).includes("private_one"));
});
test("foreign-key ON DELETE SET DEFAULT does not introduce a column default",()=>{
  const r=run("CREATE TABLE private_t (a int REFERENCES other_t(a) ON DELETE SET DEFAULT,b int,CONSTRAINT private_fk FOREIGN KEY(b) REFERENCES other_t(a) ON DELETE SET DEFAULT); ALTER TABLE private_t ADD CONSTRAINT private_other_fk FOREIGN KEY(a) REFERENCES other_t(a) ON DELETE SET DEFAULT;");
  assert.equal(r.objectAndExpressionCounts.defaults,0);
  assert.equal(r.objectAndExpressionCounts.generatedExpressions,0);
});
test("unquoted generated column names and quoted keyword names do not create clauses",()=>{
  const r=run('CREATE TABLE private_t (generated int DEFAULT 1,"GENERATED" varchar(20),"DEFAULT" text,"CHECK" text,CHECK(generated > 0));');
  assert.equal(r.objectAndExpressionCounts.generatedExpressions,0);
  assert.equal(r.objectAndExpressionCounts.defaults,1);
  assert.equal(r.objectAndExpressionCounts.checks,1);
  assert.equal(r.callSiteClasses.otherUnqualifiedName,0);
});
test("unextractable table and generated syntax keeps an explicit unresolved boundary",()=>{
  for(const sql of ["CREATE TABLE private_t AS SELECT private_call();",
    "CREATE TABLE private_t (a int GENERATED ALWAYS AS private_call());",
    "CREATE TABLE private_t (a int GENERATED BY ALWAYS AS (private_call()) STORED);"]){
    const r=run(sql);
    assert(r.objectAndExpressionCounts.unsupportedExpressionBoundaries>0);
    assert(r.reviewQueue.siteCountsByArea.EXPRESSION_BOUNDARY_UNSUPPORTED>0);
    assert.equal(r.acceptedRecovery,"NOT_VERIFIED");
  }
});
