"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm");
const crypto = require("node:crypto");
const { compare, run, SQL } = require("./mac-hub-recovery-routines.cjs");
const { buildReferences, extract, normalize } = require("./build-mac-hub-routine-references.cjs");
const { build } = require("./build-mac-hub-recovery-preflight-command.cjs");
const body = "\n BEGIN RETURN NEW; END;\n";
const reference = { label: "test_reference", schema: "public", language: "plpgsql", kind: "f",
  argumentNames: [], argumentTypes: [], returnType: 2279,
  bodyDigest: crypto.createHash("sha256").update(normalize(body)).digest("hex") };
function routine(overrides = {}) {
  return { name: reference.label, schema: "public", language: "plpgsql", body, kind: "f",
    argumentNames: null, argumentTypes: "", returnType: 2279, argumentDefaultsCount: 0,
    hasArgumentModes: false, hasVariadic: false, securityDefiner: false, strict: false,
    leakproof: false, returnsSet: false, volatility: "v", parallel: "u", hasConfig: false,
    hasSupport: false, hasTransforms: false, hasSqlBody: false, cost: 100, rows: 0,
    ownerMatchesSession: true, ...overrides };
}
function fixture(changes = {}) {
  const calls = [];
  let reads = 0;
  const config = Buffer.from("DATABASE_URL=postgresql://tester:synthetic-secret@localhost:5432/hub\n");
  const io = { realpathSync: p => p, lstatSync: p => ({
    uid: 501, mode: p.endsWith(".env.offline") ? 0o600 : 0o755, size: config.length,
    isDirectory: () => !p.includes("/bin/") && !p.endsWith(".env.offline"),
    isFile: () => p.includes("/bin/") || p.endsWith(".env.offline"), isSymbolicLink: () => false }),
    readFileSync: () => ++reads > 1 && changes.changedConfig ? Buffer.from("changed") : config };
  const execute = (file, args, options) => {
    calls.push({ file, args, options });
    if (changes.fail) return { status: 1, stderr: "synthetic-secret" };
    return { status: 0, stdout: args[0] === "--version" ? "psql (PostgreSQL) 16.14\n" :
      JSON.stringify({ version: "160014", database: "hub", user: "tester", readOnly: "on",
        address: "::1", port: 5432, routines: changes.routines || [routine()], ...changes.meta }) };
  };
  return { calls, io, execute, deps: { fs: io, execute, uid: 501, platform: "darwin",
    home: "/native/home", macUser: "native-user", references: [reference],
    lookup: async () => ({ address: "::1" }) } };
}
test("exact body/signature/context match is comparison evidence, never restore authorization", async () => {
  const f = fixture(), out = await run(f.deps);
  assert.equal(out.allObservedRoutinesMatchReferenceAndMetadata, true);
  assert.equal(out.restoreApproval, "NOT_GRANTED_BY_REFERENCE_COMPARISON");
  assert.equal(out.triggerBindingsAndReferencedObjectBehavior, "NOT_REVIEWED");
  assert.equal(out.routineExecution, "NOT_RUN");
  assert.equal(out.storageChecks, "NOT_RUN");
  assert.equal(JSON.stringify(out).includes(body.trim()), false);
  assert.equal(JSON.stringify(out).includes(reference.bodyDigest), false);
  assert.equal(JSON.stringify(out).includes("synthetic-secret"), false);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].options.input, SQL);
  assert.equal(f.calls[1].options.env.ADMIN_KEY, undefined);
  assert.equal(f.calls[1].args.includes("synthetic-secret"), false);
});
test("unknown/private names and altered bodies never escape into results or native hashes", () => {
  const out = compare({ routines: [
    routine({ name: "synthetic-secret", schema: "synthetic-secret", body: "synthetic-secret" }),
    routine({ body: "synthetic-secret", argumentNames: ["synthetic-secret"] })
  ] }, [reference]);
  assert.equal(out.allObservedRoutinesMatchReferenceAndMetadata, false);
  assert.equal(out.results[0].repositoryReferenceRecognized, false);
  assert.equal(JSON.stringify(out).includes("synthetic-secret"), false);
  assert.equal(out.results[1].checks.bodyMatchesRepositoryReference, false);
});
test("each schema, signature, execution or ownership drift remains unreviewed", () => {
  for (const drift of [{ schema: "private" }, { language: "sql" }, { kind: "p" },
    { argumentTypes: "25" }, { argumentNames: ["other"] }, { returnType: 2278 },
    { argumentDefaultsCount: 1 }, { hasArgumentModes: true }, { hasVariadic: true },
    { returnsSet: true }, { securityDefiner: true }, { strict: true }, { leakproof: true },
    { hasConfig: true }, { hasSupport: true }, { hasTransforms: true }, { hasSqlBody: true },
    { volatility: "i" }, { parallel: "s" }, { cost: 99 }, { rows: 1 }, { ownerMatchesSession: false }])
    assert.equal(compare({ routines: [routine(drift)] }, [reference])
      .allObservedRoutinesMatchReferenceAndMetadata, false);
});
test("normalization preserves internal whitespace and SQL literal content", () => {
  assert.equal(compare({ routines: [routine({ body: "\r\n BEGIN RETURN NEW; END;\r\n" })] },
    [reference]).allObservedRoutinesMatchReferenceAndMetadata, true);
  assert.equal(compare({ routines: [routine({ body: "\n BEGIN  RETURN NEW; END;\n" })] },
    [reference]).allObservedRoutinesMatchReferenceAndMetadata, false);
  assert.notEqual(normalize("BEGIN RAISE EXCEPTION 'a\r\nb'; END;"),
    normalize("BEGIN RAISE EXCEPTION 'a\nb'; END;"));
});
test("malformed private metadata and empty inventory fail closed or remain unmatched", () => {
  for (const r of [routine({ body: null }), routine({ ownerMatchesSession: "true" }),
    routine({ argumentNames: [42] }), routine({ argumentDefaultsCount: -1 })])
    assert.throws(() => compare({ routines: [r] }, [reference]), e =>
      e.code === "ROUTINE_METADATA_UNRECOGNIZED" && !e.message.includes("synthetic-secret"));
  assert.equal(compare({ routines: [] }, [reference]).allObservedRoutinesMatchReferenceAndMetadata, false);
  assert.throws(() => compare({ routines: [] }, [reference, reference]));
});
test("reference builder binds complete source bytes and rejects dynamic/escaped or unsupported SQL", () => {
  const refs = buildReferences();
  assert.ok(refs.length >= 11);
  assert.equal(new Set(refs.map(r => r.label)).size, refs.length);
  assert.ok(refs.every(r => /^[a-f0-9]{64}$/.test(r.sourceDigest) && !("body" in r)));
  const plain = "CREATE OR REPLACE FUNCTION test_reference() RETURNS TRIGGER LANGUAGE plpgsql AS $$\n BEGIN RETURN NEW; END;\n$$";
  assert.equal(extract(plain, "fixture.ts")[0].bodyDigest, reference.bodyDigest);
  for (const text of [plain.replace("TRIGGER", "INTEGER"),
    plain.replace("RETURN NEW", "RETURN ${value}"), plain.replace("RETURN NEW", "RETURN E'\\n'"),
    plain.replace("test_reference()", "test_reference(p_arg INTEGER)"), "no reference here"])
    assert.throws(() => extract(text, "fixture.ts"));
});
test("native SQL reads only catalogs, never default expressions/owner names or invokes routines", () => {
  assert.match(SQL, /^BEGIN READ ONLY;/); assert.match(SQL, /ROLLBACK;$/);
  assert.doesNotMatch(SQL, /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY|CALL|DO)\b/i);
  assert.doesNotMatch(SQL, /\bp\.proargdefaults\b|\brolpassword\b|\brolname\s*,/i);
  assert.match(SQL, /'body', p\.prosrc/);
});
test("return-type OIDs are cast to a JSON number; string metadata remains rejected", () => {
  // PostgreSQL json_build_object serializes an uncast oid as a string.
  // Keep the validator strict and fix the SQL projection, not native data coercion.
  assert.match(SQL, /'returnType', p\.prorettype::bigint/);
  assert.throws(() => compare({ routines: [routine({ returnType: "2279" })] },
    [reference]), e => e.code === "ROUTINE_METADATA_UNRECOGNIZED");
  assert.equal(compare({ routines: [routine({ returnType: 2279 })] },
    [reference]).allObservedRoutinesMatchReferenceAndMetadata, true);
});
test("changed config, endpoint, permissions or failed clients never leak definitions", async () => {
  await assert.rejects(run(fixture({ changedConfig: true }).deps));
  await assert.rejects(run(fixture({ fail: true }).deps), e => !e.message.includes("synthetic-secret"));
  for (const meta of [{ database: "other" }, { address: "::2" }, { readOnly: "off" }, { version: "160013" }])
    await assert.rejects(run(fixture({ meta }).deps));
  const f = fixture();
  f.io.lstatSync = () => ({ isSymbolicLink: () => true });
  await assert.rejects(run(f.deps));
  assert.equal(f.calls.length, 0);
});
test("checksum-packed comparison returns only sanitized observations; corruption runs nothing", async () => {
  const f = fixture({ routines: [routine({ name: "synthetic-secret", body: "synthetic-secret" })] });
  const messages = [], processMock = { argv: ["node"], platform: "darwin", getuid: () => 501 };
  const fakeRequire = name => {
    if (name === "node:fs") return f.io;
    if (name === "node:os") return { homedir: () => "/native/home", userInfo: () => ({ username: "native-user" }) };
    if (name === "node:dns/promises") return { lookup: f.deps.lookup };
    if (name === "node:child_process") return { spawnSync: f.execute };
    return require(name);
  };
  const delivered = build({ routines: true });
  vm.runInNewContext(delivered.script, { require: fakeRequire, process: processMock, URL, Buffer,
    console: { log: s => messages.push(s), error: s => messages.push(s) } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(messages.length, 1);
  assert.equal(JSON.parse(messages[0]).status, "LOCAL_ROUTINE_REFERENCE_COMPARISON_OBSERVED");
  assert.equal(messages[0].includes("synthetic-secret"), false);
  assert.equal(f.calls.length, 2);
  assert.throws(() => vm.runInNewContext(delivered.script.replace(delivered.digest, "0".repeat(64)),
    { require: fakeRequire, process: processMock, URL, Buffer }), /checksum mismatch/);
  assert.equal(f.calls.length, 2);
});