"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
function stop(code) { throw Object.assign(new Error(code), { code }); }
const TYPES = ["SEQUENCE OWNED BY", "MATERIALIZED VIEW DATA", "MATERIALIZED VIEW",
  "FOREIGN DATA WRAPPER", "FOREIGN TABLE", "EVENT TRIGGER", "DATABASE PROPERTIES",
  "PUBLICATION TABLE", "PUBLICATION TABLES IN SCHEMA", "PUBLICATION", "SUBSCRIPTION",
  "USER MAPPING", "DEFAULT ACL", "FK CONSTRAINT", "CHECK CONSTRAINT", "TABLE DATA",
  "TABLE ATTACH", "INDEX ATTACH", "SEQUENCE SET", "BLOB COMMENTS", "BLOB METADATA",
  "BLOB ACL", "ACCESS METHOD", "SECURITY LABEL", "POST-DATA BOUNDARY", "PRE-DATA BOUNDARY",
  "ENCODING", "STDSTRINGS", "SEARCHPATH", "DATABASE", "SCHEMA", "EXTENSION", "COMMENT",
  "FUNCTION", "PROCEDURE", "AGGREGATE", "LANGUAGE", "CAST", "TRANSFORM", "TYPE", "DOMAIN",
  "TABLE", "VIEW", "SEQUENCE", "DEFAULT", "CONSTRAINT", "INDEX", "TRIGGER", "RULE",
  "POLICY", "ACL", "SERVER", "BLOBS", "BLOB"].sort((a, b) => b.length - a.length);
function tocInventory(text) {
  const counts = {}; let entries = 0, unsupportedLines = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith(";")) continue;
    const m = /^\d+;\s+\d+\s+\d+\s+(.+)$/.exec(line);
    if (!m) { unsupportedLines++; continue; }
    entries++;
    const type = TYPES.find(t => m[1] === t || m[1].startsWith(t + " ")) || "UNCLASSIFIED";
    counts[type] = (counts[type] || 0) + 1;
  }
  return { entries, descriptorCounts: counts, unsupportedLines };
}
// Local lexical inventory only, not a SQL validator or executable-schema approval.
// Strings, quoted identifiers, nested comments and dollar bodies remain opaque;
// internal body bytes are preserved for comparison with public source references.
function statements(sql) {
  const out = []; let tokens = [], i = 0, line = 1, startLine = 1, metacommands = 0;
  const advance = end => { for (; i < end; i++) if (sql[i] === "\n") line++; };
  const add = (kind, value) => {
    if (!tokens.length) startLine = line;
    tokens.push({ kind, value });
    if (tokens.length > 200000) stop("ARCHIVE_SCHEMA_LEXICAL_LIMIT");
  };
  while (i < sql.length) {
    const c = sql[i];
    if (/\s/.test(c)) { advance(i + 1); continue; }
    if (sql.startsWith("--", i)) {
      const end = sql.indexOf("\n", i); advance(end < 0 ? sql.length : end); continue;
    }
    if (sql.startsWith("/*", i)) {
      let j = i + 2, depth = 1;
      while (j < sql.length && depth) {
        if (sql.startsWith("/*", j)) { depth++; j += 2; }
        else if (sql.startsWith("*/", j)) { depth--; j += 2; }
        else j++;
      }
      if (depth) stop("ARCHIVE_SCHEMA_LEXICALLY_UNSUPPORTED");
      advance(j); continue;
    }
    if (c === "\\" && (i === 0 || sql[i - 1] === "\n")) {
      const end = sql.indexOf("\n", i), j = end < 0 ? sql.length : end;
      if (!/^\\(?:unrestrict|restrict) [A-Za-z0-9]+\r?$/.test(sql.slice(i, j)) || tokens.length)
        stop("ARCHIVE_SCHEMA_METACOMMAND_UNSUPPORTED");
      metacommands++; advance(j); continue;
    }
    const dollar = c === "$" ? /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i)) : null;
    if (dollar) {
      const from = i + dollar[0].length, end = sql.indexOf(dollar[0], from);
      if (end < 0) stop("ARCHIVE_SCHEMA_LEXICALLY_UNSUPPORTED");
      add("body", sql.slice(from, end)); advance(end + dollar[0].length); continue;
    }
    const escaped = (c === "E" || c === "e") && sql[i + 1] === "'";
    if (c === "'" || c === '"' || escaped) {
      const quote = escaped ? "'" : c; let j = i + (escaped ? 2 : 1), value = "", closed = false;
      while (j < sql.length) {
        if (escaped && sql[j] === "\\") {
          // Opaque strings are not evaluated. Escaped function bodies require
          // private review rather than normalization to a reference digest.
          value += sql.slice(j, j + 2); j += 2; continue;
        }
        if (sql[j] === quote) {
          if (sql[j + 1] === quote) { value += quote; j += 2; continue; }
          j++; closed = true; break;
        }
        value += sql[j++];
      }
      if (!closed) stop("ARCHIVE_SCHEMA_LEXICALLY_UNSUPPORTED");
      add(quote === '"' ? "identifier" : escaped ? "escapedString" : "string", value);
      advance(j); continue;
    }
    const word = /^[A-Za-z_][A-Za-z0-9_$]*/.exec(sql.slice(i));
    if (word) { add("word", word[0]); advance(i + word[0].length); continue; }
    if (c === ";") {
      if (tokens.length) out.push({ tokens, startLine, endLine: line });
      tokens = []; advance(i + 1);
      if (out.length > 20000) stop("ARCHIVE_SCHEMA_LEXICAL_LIMIT");
      continue;
    }
    add("symbol", c); advance(i + 1);
  }
  if (tokens.length) stop("ARCHIVE_SCHEMA_UNTERMINATED_STATEMENT");
  return { statements: out, metacommands };
}
function schemaInventory(text, references) {
  if (!Array.isArray(references) || !references.length ||
      references.some(r => !/^[a-z_]+$/.test(r.label) || !/^[a-f0-9]{64}$/.test(r.bodyDigest)) ||
      new Set(references.map(r => r.label)).size !== references.length)
    stop("ARCHIVE_PUBLIC_REFERENCES_UNSUPPORTED");
  const parsed = statements(text), counts = {}, routines = [];
  let securityDefinerStatements = 0;
  for (const statement of parsed.statements) {
    const tokens = statement.tokens, words = tokens.filter(t => t.kind === "word").map(t => t.value.toUpperCase());
    const first = words[0] || "OTHER";
    const kind = ["CREATE", "ALTER", "SET", "SELECT", "COMMENT", "GRANT", "REVOKE"].includes(first) ? first : "OTHER";
    counts[kind] = (counts[kind] || 0) + 1;
    if (words.some((w, i) => w === "SECURITY" && words[i + 1] === "DEFINER")) securityDefinerStatements++;
    const k = tokens.findIndex(t => t.kind === "word" && ["FUNCTION", "PROCEDURE"].includes(t.value.toUpperCase()));
    if (first !== "CREATE" || k < 0 || k > 3) continue;
    const id = t => t && ["word", "identifier"].includes(t.kind);
    const name = t => t.kind === "identifier" ? t.value : t.value.toLowerCase();
    let label = null, schema = null;
    if (id(tokens[k + 1]) && tokens[k + 2]?.value === "." && id(tokens[k + 3])) {
      schema = name(tokens[k + 1]); label = name(tokens[k + 3]);
    }
    const ref = references.find(r => r.label === label);
    const as = tokens.findIndex(t => t.kind === "word" && t.value.toUpperCase() === "AS");
    const body = as >= 0 ? tokens[as + 1] : null;
    const language = tokens.findIndex(t => t.kind === "word" && t.value.toUpperCase() === "LANGUAGE");
    const languageMatches = language >= 0 && id(tokens[language + 1]) &&
      name(tokens[language + 1]) === "plpgsql";
    const row = { ordinal: routines.length + 1, startLine: statement.startLine, endLine: statement.endLine,
      publicReferenceRecognized: Boolean(ref), requiresFurtherPrivateReview: true };
    if (ref) {
      row.publicReferenceLabel = ref.label;
      row.schemaAndLanguageMatch = schema === "public" && languageMatches;
      row.bodyMatchesPublicReference = Boolean(body && ["body", "string"].includes(body.kind) &&
        crypto.createHash("sha256").update(body.value.trim()).digest("hex") === ref.bodyDigest);
    }
    // Never return unknown names, source bodies or their hashes.
    routines.push(row);
  }
  return { statementCount: parsed.statements.length, statementClassCounts: counts,
    recognizedPgDumpMetacommands: parsed.metacommands, securityDefinerStatements,
    routines, signaturesAttributesDependenciesAndTriggerBindings: "NOT_REVIEWED",
    routineReferenceBasis: "CURRENT_WORKSPACE_SOURCE_NOT_INSTALLED_RELEASE_ATTESTATION" };
}
function same(a, b) {
  return ["dev", "ino", "uid", "mode", "size", "nlink", "mtimeMs", "ctimeMs"].every(k => a[k] === b[k]);
}
function readBoundFile(io, file, uid, expected, text = false) {
  const before = io.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.uid !== uid || before.nlink !== 1 ||
      (before.mode & 0o077) || before.size !== expected.bytes) stop("ARCHIVE_FILE_METADATA_MISMATCH");
  const fd = io.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    if (!same(before, io.fstatSync(fd))) stop("ARCHIVE_FILE_CHANGED");
    const hash = crypto.createHash("sha256"), parts = []; const buffer = Buffer.alloc(65536); let position = 0;
    for (;;) {
      const n = io.readSync(fd, buffer, 0, buffer.length, position);
      if (!n) break;
      position += n; if (position > before.size) stop("ARCHIVE_FILE_CHANGED");
      hash.update(buffer.subarray(0, n));
      if (text) parts.push(Buffer.from(buffer.subarray(0, n)));
    }
    buffer.fill(0);
    if (position !== before.size || !same(before, io.fstatSync(fd)) || !same(before, io.lstatSync(file)))
      stop("ARCHIVE_FILE_CHANGED");
    if (hash.digest("hex") !== expected.sha256) stop("ARCHIVE_REPORTED_HASH_MISMATCH");
    return text ? Buffer.concat(parts).toString("utf8") : null;
  } finally { io.closeSync(fd); }
}
function validateBinding(binding) {
  if (!binding || !/^backup_[a-f0-9]{24}$/.test(binding.directory) ||
      !/^[a-f0-9]{64}$/.test(binding.clusterFingerprint) || !/^[a-f0-9]{64}$/.test(binding.databaseFingerprint) ||
      !Array.isArray(binding.files) || binding.files.length !== 3 ||
      new Set(binding.files.map(f => f.name)).size !== 3 ||
      !["database.dump", "archive-list.txt", "schema-review.sql"].every(n => binding.files.some(f => f.name === n)) ||
      binding.files.some(f => !Number.isSafeInteger(f.bytes) || f.bytes < 1 || f.bytes > 16 * 1024 ** 2 ||
        !/^[a-f0-9]{64}$/.test(f.sha256))) stop("ARCHIVE_APPROVAL_BINDING_REQUIRED");
  return binding;
}
function requireNoGrantingACL(file, execute) {
  const result = execute("/bin/ls", ["-lde", file], {
    env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", HOME: "/nonexistent", LC_ALL: "C" },
    encoding: "utf8", timeout: 3500, killSignal: "SIGKILL", maxBuffer: 65536
  });
  if (result.error || result.status !== 0) stop("ARCHIVE_ACCESS_ACL_UNVERIFIED");
  const lines = String(result.stdout).trimEnd().split(/\r?\n/);
  if (!/^[d-][rwxStTs-]{9}(?:[+@])?\s/.test(lines[0]) ||
      lines.slice(1).some(line => line.trim() && !/^\s*\d+:\s/.test(line)) ||
      lines.slice(1).some(line => /\ballow\b/.test(line))) stop("ARCHIVE_ACCESS_ACL_UNVERIFIED");
}
function collect({ binding, references, ...deps }) {
  validateBinding(binding);
  const uid = deps.uid ?? process.getuid?.(), node = deps.node ?? Number(process.versions.node.split(".")[0]);
  if ((deps.platform || process.platform) !== "darwin" || (deps.arch || process.arch) !== "arm64" ||
      !Number.isInteger(uid) || uid <= 0 || !Number.isInteger(node) || node < 22)
    stop("NATIVE_MAC_NODE22_USER_REQUIRED");
  const io = deps.fs || fs, home = io.realpathSync(deps.home || os.userInfo().homedir);
  const directory = path.join(home, "GuardianPosseHub-recovery", binding.directory);
  const dirs = [home, path.dirname(directory), directory].map((p, i) => {
    const st = io.lstatSync(p);
    if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid || (st.mode & (i ? 0o077 : 0o022)))
      stop("ARCHIVE_DIRECTORY_ACCESS_UNSAFE");
    return { p, st };
  });
  const contents = {};
  const execute = deps.execute || spawnSync;
  for (const d of dirs.slice(1)) requireNoGrantingACL(d.p, execute);
  for (const f of binding.files) requireNoGrantingACL(path.join(directory, f.name), execute);
  for (const f of binding.files) contents[f.name] = readBoundFile(io, path.join(directory, f.name), uid, f, f.name !== "database.dump");
  const toc = tocInventory(contents["archive-list.txt"]), schema = schemaInventory(contents["schema-review.sql"], references);
  const routinePolicy = deps.schemaPolicy ? deps.schemaPolicy(contents["schema-review.sql"]) : null;
  // Rebind every retained artifact after parsing; no immutable schema is changed.
  for (const f of binding.files) readBoundFile(io, path.join(directory, f.name), uid, f);
  for (const d of dirs) {
    const st = io.lstatSync(d.p);
    if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid || st.mode !== d.st.mode ||
        st.ino !== d.st.ino || st.dev !== d.st.dev) stop("ARCHIVE_DIRECTORY_CHANGED");
  }
  for (const d of dirs.slice(1)) requireNoGrantingACL(d.p, execute);
  for (const f of binding.files) requireNoGrantingACL(path.join(directory, f.name), execute);
  return { schema: "gp.mac-hub.archive-review-inventory.v1",
    status: "EXACT_ARCHIVE_REVIEW_INVENTORY_OBSERVED", reportedArtifactHashesMatch: true,
    clusterFingerprint: binding.clusterFingerprint, databaseFingerprint: binding.databaseFingerprint,
    targetBindingScope: "OPERATOR_REPORTED_BACKUP_FILES_NOT_LIVE_DATABASE_OR_SIGNED_ATTESTATION",
    toc, executableSchema: schema, ...(routinePolicy ? { routineAndTriggerPolicy: routinePolicy } : {}),
    privateNamesBodiesAndUnknownDigestsReturned: false,
    databaseAccess: "NONE", subprocessesStarted: true, subprocessScope: "NATIVE_ACL_METADATA_ONLY",
    localFilesWritten: false, sqlExecuted: false,
    tableRecords: "ARCHIVE_HASHED_LOCALLY_NOT_PARSED_OR_RETURNED", archiveReview: "INCOMPLETE_INVENTORY_ONLY",
    restoreApproval: "NOT_GRANTED_BY_INVENTORY_OR_BODY_COMPARISON", restoreExecuted: false,
    acceptedRecovery: "NOT_VERIFIED", servicesRestarted: false, accountsCreated: false, encodeRequested: false };
}
function failure(error) {
  const codes = new Set(["ARCHIVE_APPROVAL_BINDING_REQUIRED", "NATIVE_MAC_NODE22_USER_REQUIRED",
    "ARCHIVE_FILE_METADATA_MISMATCH", "ARCHIVE_FILE_CHANGED", "ARCHIVE_REPORTED_HASH_MISMATCH",
    "ARCHIVE_DIRECTORY_ACCESS_UNSAFE", "ARCHIVE_DIRECTORY_CHANGED", "ARCHIVE_PUBLIC_REFERENCES_UNSUPPORTED",
    "ARCHIVE_ACCESS_ACL_UNVERIFIED",
    "ARCHIVE_SCHEMA_LEXICAL_LIMIT", "ARCHIVE_SCHEMA_LEXICALLY_UNSUPPORTED",
    "ARCHIVE_SCHEMA_METACOMMAND_UNSUPPORTED", "ARCHIVE_SCHEMA_UNTERMINATED_STATEMENT"]);
  return { schema: "gp.mac-hub.archive-review-inventory.v1", status: "STOPPED",
    reason: codes.has(error?.code) ? error.code : "ARCHIVE_REVIEW_UNAVAILABLE",
    rawErrorsAndPrivateContentsReturned: false, localFilesWritten: false, sqlExecuted: false,
    databaseAccess: "NONE", restoreExecuted: false, acceptedRecovery: "NOT_VERIFIED" };
}
module.exports = { collect, failure, validateBinding, tocInventory, statements, schemaInventory, readBoundFile };
