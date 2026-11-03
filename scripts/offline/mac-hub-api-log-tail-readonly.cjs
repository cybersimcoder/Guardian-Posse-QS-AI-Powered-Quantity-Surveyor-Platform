"use strict";

// No arbitrary log strings, paths, versions, hashes or exception messages leave
// this classifier. Path matches use only the two already-approved API locations.
function classifyApiLogTail(bytes, home, startsMidFile) {
  const path = require("node:path"), { pathToFileURL } = require("node:url");
  const text = bytes.toString("utf8").replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
  const completeEnd = text.endsWith("\n");
  const lines = text.split(/\r?\n/);
  if (startsMidFile) lines.shift();
  lines.pop(); // Discard the trailing empty element or incomplete final line.
  const rules = [
    ["NODE_MODULE_NOT_FOUND", /\b(?:MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND)\b|Cannot find module /],
    ["NODE_PACKAGE_NOT_FOUND", /Cannot find package /],
    ["FILE_OR_PATH_MISSING", /\bENOENT\b/],
    ["ADDRESS_ALREADY_IN_USE", /\bEADDRINUSE\b/],
    ["PERMISSION_DENIED", /\b(?:EACCES|EPERM)\b/],
    ["SHARED_LIBRARY_LOAD_FAILURE", /Library not loaded:|Symbol not found:|dyld\[\d+\]:/],
    ["NODE_SYNTAX_ERROR", /^\s*SyntaxError(?: \[[A-Z_]+\])?:/],
    ["NODE_UNSUPPORTED_OPTION", /(?:^|:\s*)bad option:/],
    ["CONNECTION_REFUSED", /\bECONNREFUSED\b/],
    ["DATABASE_AUTHENTICATION_FAILURE", /password authentication failed for user/],
    ["MEMORY_EXHAUSTION", /JavaScript heap out of memory|Reached heap limit/],
  ];
  const locations = [
    ["LEGACY_API_DEPLOYMENT", path.join(home, ".guardian-posse/api-server/dist/index.mjs")],
    ["HUB_CHECKOUT_API_BUILD", path.join(home, "GuardianPosseHub/artifacts/api-server/dist/index.mjs")],
  ];
  return {
    completeLinesInspected: lines.length,
    initialPartialLineDiscarded: !!startsMidFile,
    trailingPartialLineDiscarded: text.length > 0 && !completeEnd,
    recognizedErrors: rules.map(([category, expression]) => ({
      category, matchingLines: lines.filter(line => expression.test(line)).length,
    })).filter(row => row.matchingLines > 0),
    knownPathMatches: locations.map(([identifier, file]) => {
      const spellings = [file, pathToFileURL(file).href];
      return { identifier,
        mentioned: lines.some(line => spellings.some(s => line.includes(s))),
        missingModuleMessageMatched: lines.some(line => spellings.some(s =>
          line.includes("Cannot find module '" + s + "'") || line.includes('Cannot find module "' + s + '"'))) };
    }),
    interpretation: "HISTORICAL_LOG_TEXT_NOT_CURRENT_RUNTIME_PROOF",
    rawLogTextReturned: false, arbitraryIdentifiersReturned: false,
  };
}

function collectBoundedApiLog(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const result = { status: "BOUNDED_API_LOG_TAIL_CLASSIFIED", maximumBytesRead: 32768, bytesRead: 0,
    writesPerformed: false, databaseConnected: false, envFilesRead: false,
    applicationCodeExecuted: false, servicesChanged: false, restoreAuthorized: false };
  let fd, stage = "HOST";
  class Stop extends Error { constructor(reason) { super("STOP"); this.reason = reason; } }
  const check = (ok, reason) => { if (!ok) throw new Stop(reason); };
  const same = (a, b) => ["dev","ino","uid","mode","nlink","size","mtimeMs","ctimeMs"].every(k => a[k] === b[k]);
  try {
    check((deps.platform || process.platform) === "darwin" && Number.isInteger(uid) && uid > 0,
      "MAC_NORMAL_USER_REQUIRED");
    check(typeof home === "string" && path.isAbsolute(home) && home !== "/" &&
      home.length <= 4096 && !/[\x00-\x1f\x7f]/.test(home), "HOME_NOT_VERIFIED");
    stage = "TEMP_DIRECTORY";
    check(fs.realpathSync("/tmp") === "/private/tmp" && fs.realpathSync("/private/tmp") === "/private/tmp",
      "EXPECTED_MAC_TEMP_LAYOUT_REQUIRED");
    const parent = fs.lstatSync("/private/tmp");
    check(parent.isDirectory() && !parent.isSymbolicLink() && parent.uid === 0 && !!(parent.mode & 0o1000),
      "SYSTEM_STICKY_TEMP_DIRECTORY_REQUIRED");
    stage = "LOG_OPEN";
    const file = "/private/tmp/gp-api-server.err";
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const before = fs.fstatSync(fd);
    check(before.isFile() && before.uid === uid && before.nlink === 1 && !(before.mode & 0o022),
      "OWNED_SINGLE_LINK_NON_WRITABLE_LOG_REQUIRED");
    check(Number.isSafeInteger(before.size) && before.size >= 0, "LOG_SIZE_NOT_SUPPORTED");
    check(same(before, fs.lstatSync(file)), "LOG_IDENTITY_CHANGED");
    stage = "BOUNDED_TAIL_READ";
    const length = Math.min(before.size, result.maximumBytesRead), offset = before.size - length;
    const bytes = Buffer.alloc(length);
    while (result.bytesRead < length) {
      const n = fs.readSync(fd, bytes, result.bytesRead, length - result.bytesRead, offset + result.bytesRead);
      check(Number.isInteger(n) && n > 0 && n <= length - result.bytesRead, "LOG_CHANGED_DURING_READ");
      result.bytesRead += n;
    }
    stage = "LOG_STABILITY";
    check(same(before, fs.fstatSync(fd)) && same(before, fs.lstatSync(file)), "LOG_CHANGED_DURING_READ");
    check(fs.realpathSync("/tmp") === "/private/tmp" && fs.realpathSync("/private/tmp") === "/private/tmp",
      "TEMP_DIRECTORY_CHANGED");
    stage = "CLASSIFY";
    return { ...result, observedLogBytes: before.size, wholeLogRead: offset === 0,
      logMetadataStableDuringRead: true, fileGroupOrOtherReadable: !!(before.mode & 0o044),
      ...classifyApiLogTail(bytes, home, offset > 0) };
  } catch (error) {
    return { ...result, status: "BOUNDED_API_LOG_CHECK_STOPPED", stage,
      reason: error instanceof Stop ? error.reason : "CHECK_UNAVAILABLE",
      classificationsWithheld: true, rawErrorsReturned: false, rawLogTextReturned: false };
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
  }
}
module.exports = { classifyApiLogTail, collectBoundedApiLog };
if (require.main === module) console.log(JSON.stringify(collectBoundedApiLog(), null, 2));
