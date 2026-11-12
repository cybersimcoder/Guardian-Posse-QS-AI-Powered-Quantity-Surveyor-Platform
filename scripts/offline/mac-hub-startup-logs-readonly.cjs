"use strict";

function classifyHubStartupTail(bytes, startsMidFile) {
  const text = bytes.toString("utf8").replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
  const lines = text.split(/\r?\n/), completeEnd = text.endsWith("\n");
  if (startsMidFile) lines.shift();
  lines.pop(); // Discard the trailing empty element or incomplete final line.
  const rules = [
    ["ENV_FILE_MISSING", /ERROR: [^\r\n]*\.env[^ \r\n]* not found/],
    ["DATABASE_URL_UNSET", /ERROR: DATABASE_URL is not set/],
    ["DATABASE_SOCKET_STALE", /PostgreSQL socket path stored in DATABASE_URL is stale/],
    ["DATABASE_UNREACHABLE", /ERROR: Cannot reach (?:the database|PostgreSQL)/],
    ["DATABASE_USERNAME_UNSPECIFIED", /no PostgreSQL user name specified in startup packet/],
    ["DATABASE_AUTHENTICATION_FAILURE", /password authentication failed for user/],
    ["DATABASE_RELATION_MISSING", /\b42P01\b|relation [^\r\n]{0,500} does not exist/],
    ["DATABASE_COLUMN_MISSING", /\b42703\b|column [^\r\n]{0,500} does not exist/],
    ["OLLAMA_EXECUTABLE_NOT_FOUND", /ERROR: 'ollama' was not found on your PATH/],
    ["OLLAMA_UNRESPONSIVE", /ERROR: Ollama was found on PATH but did not respond/],
    ["NUCLEUS_SDK_BUILD_OUTPUT_MISSING", /Nucleus SDK build output is missing; API cannot start/],
    ["NUCLEUS_SDK_MODULE_NOT_FOUND", /Cannot find module ['"][^\r\n]*\/lib\/nucleus-sdk\/dist\/index\.js['"]/],
    ["NUCLEUS_CODEBOOK_MISSING", /ERROR: configured Nucleus codebook is missing:/],
    ["NODE_MODULE_NOT_FOUND", /\b(?:MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND)\b|Cannot find module /],
    ["NODE_PACKAGE_NOT_FOUND", /Cannot find package /],
    ["NODE_BUILTIN_UNAVAILABLE", /\bERR_UNKNOWN_BUILTIN_MODULE\b|No such built-in module:/],
    ["NODE_SQLITE_BUILTIN_UNAVAILABLE", /No such built-in module: node:sqlite/],
    ["NODE_RUNTIME_INCOMPATIBLE", /\bERR_PNPM_UNSUPPORTED_ENGINE\b|Your Node version is incompatible|This version of pnpm requires/],
    ["NODE_MODULE_FORMAT_ERROR", /\b(?:ERR_REQUIRE_ESM|ERR_UNKNOWN_FILE_EXTENSION)\b/],
    ["NODE_SYNTAX_ERROR", /\bSyntaxError(?: \[[A-Z_]+\])?:/],
    ["JAVASCRIPT_REFERENCE_OR_TYPE_ERROR", /\b(?:ReferenceError|TypeError):/],
    ["NATIVE_MODULE_ABI_OR_ARCH_ERROR", /\bNODE_MODULE_VERSION\b|wrong architecture|incompatible architecture|\bERR_DLOPEN_FAILED\b/],
    ["PACKAGE_MANAGER_NOT_FOUND", /pnpm: command not found|pnpm: No such file or directory/],
    ["NODE_EXECUTABLE_NOT_FOUND", /node: command not found|node: No such file or directory/],
    ["PNPM_CONFIGURATION_OR_LOCKFILE_ERROR", /\bERR_PNPM_(?:PNPMFILE|LOCKFILE_CONFIG_MISMATCH|OUTDATED_LOCKFILE|CONFIG_CONFLICT)\b/],
    ["BUILD_COMMAND_FAILURE", /\b(?:ELIFECYCLE|ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL)\b/],
    ["TYPESCRIPT_BUILD_ERROR", /\berror TS\d{4}:/],
    ["FILE_OR_PATH_MISSING", /\bENOENT\b/],
    ["ADDRESS_ALREADY_IN_USE", /\bEADDRINUSE\b/],
    ["PERMISSION_DENIED", /\b(?:EACCES|EPERM)\b/],
    ["CONNECTION_REFUSED", /\bECONNREFUSED\b/],
    ["SHARED_LIBRARY_LOAD_FAILURE", /Library not loaded:|Symbol not found:|dyld\[\d+\]:/],
    ["MEMORY_EXHAUSTION", /JavaScript heap out of memory|Reached heap limit/],
    ["SHELL_SOURCE_ERROR", /syntax error near unexpected token|unexpected EOF while looking for matching/],
    ["INSTALLATION_RECEIPT_WRITE_FAILED", /ERROR: installation receipt could not be written:/],
    ["INSTALLATION_RECEIPT_VERIFICATION_FAILED", /ERROR: installation receipt verification failed:/],
    ["INSTALLATION_NOT_READY", /ERROR: installation is NOT_READY;/],
    ["SUPERVISED_NOT_READY_MODE", /NOT_READY receipt retained; keeping services running for diagnosis/],
  ];
  const recognizedErrors = rules.map(([category, expression]) => {
    const positions = [];
    lines.forEach((line, i) => { if (expression.test(line)) positions.push(i); });
    return { category, matchingLines: positions.length,
      lastMatchingLineFromEnd: positions.length ? lines.length - 1 - positions[positions.length - 1] : null };
  }).filter(row => row.matchingLines > 0);
  return { completeLinesInspected: lines.length, initialPartialLineDiscarded: !!startsMidFile,
    trailingPartialLineDiscarded: text.length > 0 && !completeEnd,
    classification: recognizedErrors.length ? "RECOGNIZED_SIGNATURES" : "NO_RECOGNIZED_SIGNATURES",
    recognizedErrors, absenceOfMatchesDoesNotEstablishHealth: true,
    interpretation: "HISTORICAL_LOG_TEXT_NOT_CURRENT_RUNTIME_PROOF",
    rawLogTextReturned: false, arbitraryIdentifiersReturned: false };
}

function collectBoundedHubStartupLogs(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const out = { status: "BOUNDED_HUB_LOGS_CLASSIFIED", maximumBytesPerLog: 32768, maximumTotalBytesRead: 65536,
    totalBytesRead: 0, writesPerformed: false, databaseConnected: false, applicationCodeExecuted: false,
    envFilesRead: false, servicesChanged: false, restoreAuthorized: false };
  class Stop extends Error { constructor(reason) { super("STOP"); this.reason = reason; } }
  const safeOsError = e => ["ENOENT","EACCES","EPERM","ELOOP","ENOTDIR","EMFILE","ENFILE"].includes(e?.code)
    ? e.code : "CHECK_UNAVAILABLE";
  const check = (ok, reason) => { if (!ok) throw new Stop(reason); };
  const same = (a, b) => ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k => a[k] === b[k]);
  let stage = "HOST";
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0 &&
      typeof home === "string" && path.isAbsolute(home) && home !== "/" && home.length <= 4096 &&
      !/[\x00-\x1f\x7f]/.test(home), "MAC_NORMAL_USER_REQUIRED");
    stage = "LOADED_HUB_DEFINITION";
    const r = (deps.execute || require("node:child_process").spawnSync)("/bin/launchctl",
      ["print", "gui/" + uid + "/com.guardianposse.hub"], {
        env: { HOME: home, PATH: "/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
        encoding: "utf8", timeout: 3000, maxBuffer: 131072, stdio: ["ignore", "pipe", "pipe"],
      });
    check(!r.error && !r.signal && r.status === 0 && typeof r.stdout === "string", "LOADED_HUB_DEFINITION_UNAVAILABLE");
    const loaded = { "stdout path": [], "stderr path": [] };
    for (const line of r.stdout.split(/\r?\n/)) {
      const m = /^\t(stdout path|stderr path) = (.*)$/.exec(line);
      if (m) loaded[m[1]].push(m[2]);
    }
    stage = "TEMP_DIRECTORY";
    check(fs.realpathSync("/tmp") === "/private/tmp" && fs.realpathSync("/private/tmp") === "/private/tmp",
      "EXPECTED_MAC_TEMP_LAYOUT_REQUIRED");
    const parent = fs.lstatSync("/private/tmp");
    check(parent.isDirectory() && !parent.isSymbolicLink() && parent.uid === 0 && !!(parent.mode & 0o1000),
      "SYSTEM_STICKY_TEMP_DIRECTORY_REQUIRED");
    const specifications = [
      ["STDOUT", "stdout path", "guardianposse-hub.log"],
      ["STDERR", "stderr path", "guardianposse-hub-err.log"],
    ];
    out.logs = specifications.map(([role, field, name]) => {
      const row = { role, bytesRead: 0 }; let fd, logStage = "CONFIGURED_PATH";
      try {
        check(loaded[field].length === 1, "CONFIGURED_LOG_PATH_MISSING_OR_AMBIGUOUS");
        check(["/tmp/" + name, "/private/tmp/" + name].includes(loaded[field][0]),
          "CONFIGURED_LOG_PATH_NOT_ALLOWLISTED");
        logStage = "LOG_OPEN";
        const file = "/private/tmp/" + name;
        fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
        const before = fs.fstatSync(fd);
        check(before.isFile() && before.uid === uid && before.nlink === 1 && !(before.mode & 0o022),
          "OWNED_SINGLE_LINK_NON_WRITABLE_LOG_REQUIRED");
        check(Number.isSafeInteger(before.size) && before.size >= 0, "LOG_SIZE_NOT_SUPPORTED");
        check(same(before, fs.lstatSync(file)), "LOG_IDENTITY_CHANGED");
        logStage = "BOUNDED_TAIL_READ";
        const length = Math.min(before.size, out.maximumBytesPerLog), offset = before.size - length;
        const bytes = Buffer.alloc(length);
        while (row.bytesRead < length) {
          const n = fs.readSync(fd, bytes, row.bytesRead, length - row.bytesRead, offset + row.bytesRead);
          check(Number.isInteger(n) && n > 0 && n <= length - row.bytesRead, "LOG_CHANGED_DURING_READ");
          row.bytesRead += n;
        }
        logStage = "LOG_STABILITY";
        check(same(before, fs.fstatSync(fd)) && same(before, fs.lstatSync(file)), "LOG_CHANGED_DURING_READ");
        check(fs.realpathSync("/tmp") === "/private/tmp" && fs.realpathSync("/private/tmp") === "/private/tmp",
          "TEMP_DIRECTORY_CHANGED");
        return { ...row, status: "LOG_TAIL_CLASSIFIED", observedLogBytes: before.size,
          wholeLogRead: offset === 0, logMetadataStableDuringRead: true,
          fileGroupOrOtherReadable: !!(before.mode & 0o044), ...classifyHubStartupTail(bytes, offset > 0) };
      } catch (e) {
        return { ...row, status: "LOG_CHECK_STOPPED", stage: logStage,
          reason: e instanceof Stop ? e.reason : safeOsError(e),
          classificationsWithheld: true, rawErrorsReturned: false, rawLogTextReturned: false };
      } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
    });
    out.totalBytesRead = out.logs.reduce((sum, row) => sum + row.bytesRead, 0);
    const classified = out.logs.filter(row => row.status === "LOG_TAIL_CLASSIFIED").length;
    out.status = classified === 2 ? out.status : classified ? "PARTIAL_HUB_LOG_CLASSIFICATION" : "HUB_LOG_CHECK_STOPPED";
    return out;
  } catch (e) {
    return { ...out, status: "HUB_LOG_CHECK_STOPPED", stage,
      reason: e instanceof Stop ? e.reason : safeOsError(e),
      rawErrorsReturned: false, rawLogTextReturned: false };
  }
}
module.exports = { classifyHubStartupTail, collectBoundedHubStartupLogs };
if (require.main === module) console.log(JSON.stringify(collectBoundedHubStartupLogs(), null, 2));
