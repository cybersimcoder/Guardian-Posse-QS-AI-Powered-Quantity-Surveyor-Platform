"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const crypto = require("node:crypto"), { spawnSync } = require("node:child_process");
const review = require("./mac-hub-archive-review.cjs"), renderer = require("./render-mac-hub-archive-review.cjs");
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
const body = "BEGIN\n  RETURN;\nEND;";
const refs = [{ label: "known_guard", bodyDigest: sha(body) }];
const sql = `-- private comment\nCREATE FUNCTION public.known_guard() RETURNS void LANGUAGE plpgsql AS $fn$\n${body}\n$fn$;\n`;
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-archive-review-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const directory = "backup_" + "a".repeat(24), parent = path.join(home, "GuardianPosseHub-recovery");
  const run = path.join(parent, directory);
  fs.mkdirSync(parent, { mode: 0o700 }); fs.mkdirSync(run, { mode: 0o700 });
  const contents = {
    "database.dump": "synthetic-private-records",
    "archive-list.txt": "; private header\n1; 1255 40 FUNCTION public private_name() private_owner\n2; 1259 50 TABLE public private_table private_owner\n3; 0 50 TABLE DATA public private_table private_owner\n",
    "schema-review.sql": sql
  };
  const binding = { directory, clusterFingerprint: "a".repeat(64), databaseFingerprint: "b".repeat(64),
    files: Object.entries(contents).map(([name, value]) => ({ name, bytes: Buffer.byteLength(value), sha256: sha(value) })) };
  for (const [name, value] of Object.entries(contents)) fs.writeFileSync(path.join(run, name), value, { mode: 0o600 });
  const calls = [];
  const deps = { home, uid: process.getuid(), platform: "darwin", arch: "arm64", node: 22,
    execute: (tool, args, options) => {
      calls.push({ tool, args, options });
      assert.equal(tool, "/bin/ls");
      assert.equal(options.timeout, 3500);
      assert.equal(options.env.PGPASSWORD, undefined);
      assert.equal(options.env.SESSION_SECRET, undefined);
      return { status: 0, stdout: (args[1].endsWith(directory) || args[1].endsWith("GuardianPosseHub-recovery")
        ? "drwx------" : "-rw-------") + " 1 synthetic-owner group 123 Jan 1 fixture\n" };
    } };
  return { home, run, contents, binding, deps, calls };
}
test("TOC inventory returns only public descriptors/counts, not private object names or header values", () => {
  const result = review.tocInventory("; private-header\n1; 0 0 FUNCTION public private_name owner\n2; 1 2 TABLE DATA public secret owner\n3; 1 1 WEIRD private owner\nunrecognized-private-line\n");
  assert.equal(result.entries, 3);
  assert.equal(result.descriptorCounts.FUNCTION, 1);
  assert.equal(result.descriptorCounts["TABLE DATA"], 1);
  assert.equal(result.descriptorCounts.UNCLASSIFIED, 1);
  assert.equal(result.unsupportedLines, 1);
  assert.equal(JSON.stringify(result).includes("private"), false);
});
test("lexical statements preserve dollar-body internal bytes and ignore comments/literal semicolons", () => {
  const result = review.statements("/* outer /* nested */ comment */\n" + sql +
    "SELECT ';CREATE FUNCTION SECURITY DEFINER'; -- ignored\n");
  assert.equal(result.statements.length, 2);
  assert.equal(result.statements[0].tokens.find(t => t.kind === "body").value.trim(), body);
  assert.equal(review.schemaInventory(sql + "SELECT 'SECURITY DEFINER';", refs).securityDefinerStatements, 0);
});
test("known routine body comparison still leaves all execution/restore authority ungranted", () => {
  const result = review.schemaInventory(sql, refs);
  assert.equal(result.routines[0].bodyMatchesPublicReference, true);
  assert.equal(result.routines[0].schemaAndLanguageMatch, true);
  assert.equal(result.routines[0].requiresFurtherPrivateReview, true);
  assert.equal(result.signaturesAttributesDependenciesAndTriggerBindings, "NOT_REVIEWED");
});
test("internal CRLF changes do not normalize to reference; recognized changed body needs review", () => {
  const result = review.schemaInventory(sql.replace("RETURN;\nEND", "RETURN;\r\nEND"), refs);
  assert.equal(result.routines[0].bodyMatchesPublicReference, false);
});
test("unknown routine names/bodies/hashes remain private; security-definer flag survives", () => {
  const unknown = "CREATE FUNCTION public.private_fn() RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$private-literal$$;";
  const result = review.schemaInventory(unknown, refs);
  assert.equal(result.securityDefinerStatements, 1);
  assert.equal(result.routines[0].publicReferenceRecognized, false);
  for (const privateValue of ["private_fn", "private-literal", sha("private-literal")])
    assert.equal(JSON.stringify(result).includes(privateValue), false);
});
test("quoted names/single-quoted SQL bodies and ordinary escaped strings are handled without execution", () => {
  const result = review.schemaInventory('CREATE FUNCTION "public"."known_guard"() RETURNS void LANGUAGE plpgsql AS ' +
    "'" + body.replace(/'/g, "''") + "'; SELECT E'escaped\\\\\\'literal';", refs);
  assert.equal(result.routines[0].bodyMatchesPublicReference, true);
  assert.equal(result.statementCount, 2);
});
test("unterminated quotes/comments/statements and unsupported psql metacommands fail closed", () => {
  for (const input of ["SELECT '", "/*", "SELECT 1", "SELECT $$unfinished", "\\connect private\n", "\\! external-command\n"]) {
    assert.throws(() => review.statements(input));
  }
  assert.equal(review.statements("\\restrict abc123\nSELECT 1;\n\\unrestrict abc123\n").metacommands, 2);
});
test("binding refuses alternate paths, excess files, arbitrary names or malformed digests", t => {
  const f = fixture(t);
  for (const binding of [{ ...f.binding, directory: "../private" },
    { ...f.binding, files: [...f.binding.files, f.binding.files[0]] },
    { ...f.binding, files: f.binding.files.map((r, i) => i ? r : { ...r, name: ".env.offline" }) },
    { ...f.binding, files: f.binding.files.map((r, i) => i ? r : { ...r, sha256: "bad" }) }])
    assert.throws(() => review.validateBinding(binding));
});
test("complete synthetic collection reads exact files only and never grants restore/recovery", t => {
  const f = fixture(t);
  const before = f.binding.files.map(r => fs.readFileSync(path.join(f.run, r.name)));
  const result = review.collect({ binding: f.binding, references: refs, ...f.deps });
  assert.equal(result.status, "EXACT_ARCHIVE_REVIEW_INVENTORY_OBSERVED");
  assert.equal(result.reportedArtifactHashesMatch, true);
  assert.equal(result.localFilesWritten, false);
  assert.equal(result.sqlExecuted, false);
  assert.equal(result.databaseAccess, "NONE");
  assert.equal(result.archiveReview, "INCOMPLETE_INVENTORY_ONLY");
  assert.equal(result.acceptedRecovery, "NOT_VERIFIED");
  assert.equal(f.calls.length, 10);
  for (let i = 0; i < before.length; i++) assert.deepEqual(fs.readFileSync(path.join(f.run, f.binding.files[i].name)), before[i]);
  assert.equal(JSON.stringify(result).includes("private-records"), false);
  assert.equal(JSON.stringify(result).includes("private_name"), false);
});
test("modified bytes, symlinks, broad permissions and hardlinks are refused", t => {
  for (const mode of ["bytes", "symlink", "permissions", "hardlink"]) {
    const f = fixture(t), file = path.join(f.run, "database.dump");
    if (mode === "bytes") fs.writeFileSync(file, "x".repeat(f.contents["database.dump"].length));
    if (mode === "symlink") { fs.renameSync(file, file + ".original"); fs.symlinkSync(file + ".original", file); }
    if (mode === "permissions") fs.chmodSync(file, 0o644);
    if (mode === "hardlink") fs.linkSync(file, file + ".link");
    assert.throws(() => review.collect({ binding: f.binding, references: refs, ...f.deps }));
  }
});
test("granting ACLs and unsupported/root hosts stop without database or file writes", t => {
  const f = fixture(t);
  assert.throws(() => review.collect({ binding: f.binding, references: refs, ...f.deps,
    execute: () => ({ status: 0, stdout: "drwx------+ 1 owner staff 20 fixture\n 0: everyone allow read\n" }) }));
  for (const patch of [{ platform: "linux" }, { uid: 0 }, { arch: "x64" }, { node: 20 }])
    assert.throws(() => review.collect({ binding: f.binding, references: refs, ...f.deps, ...patch }));
});
test("failure output never exposes unknown raw messages or claims completed review", () => {
  const result = review.failure({ code: "private", message: "private-value" });
  assert.equal(JSON.stringify(result).includes("private"), false);
  assert.equal(result.restoreExecuted, false);
  assert.equal(result.acceptedRecovery, "NOT_VERIFIED");
});
test("embedded reader compiles and refuses unsupported host without legacy runtime dependencies", t => {
  const f = fixture(t), { command, sha256 } = renderer.build(f.binding);
  assert.equal(sha(command), sha256);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(renderer.MARKER));
  const check = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  if (process.platform !== "darwin") {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
    assert.equal(run.stderr, "");
  }
});
test("self-contained HTML Copy and manual fallback deliver the exact tested macro", async t => {
  const f = fixture(t), { createRequire } = require("node:module");
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  const html = renderer.render(f.binding);
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)=/i);
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://local.example/" });
  let copied;
  Object.defineProperty(dom.window.navigator, "clipboard", { value: { writeText: async v => { copied = v; } } });
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(copied, renderer.build(f.binding).command);
  dom.window.navigator.clipboard.writeText = async () => { throw Error("denied"); };
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const box = dom.window.document.getElementById("command");
  assert.equal(box.selectionEnd - box.selectionStart, copied.length);
  dom.window.close();
});
