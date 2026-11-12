"use strict";
const fs = require("node:fs"), path = require("node:path");
const { refuse, digest, assertPolicy } = require("./contract.cjs");
function privateDirectory(p, uid) {
  const s = fs.lstatSync(p);
  if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== uid || (s.mode & 0o077))
    refuse("UNSAFE_ACCEPTANCE_STATE_DIRECTORY");
}
// Fixture-testable persistence primitive, NOT a native launcher or approval issuer.
// It creates no directories, never deletes claims and never retries an attempt.
function claimAttempt(policy, { uid = process.getuid?.(), now = Date.now() } = {}) {
  assertPolicy(policy);
  if (!Number.isInteger(uid) || uid <= 0 || !Number.isSafeInteger(now) ||
      now < Date.parse(policy.manifest.issuedAt) || now >= policy.expiresAt) refuse("ACCEPTANCE_CLAIM_REFUSED");
  privateDirectory(policy.manifest.runRoot, uid);
  if (fs.realpathSync(policy.manifest.runRoot) !== policy.manifest.runRoot) refuse("ACCEPTANCE_ROOT_NOT_CANONICAL");
  privateDirectory(policy.directories.state, uid);
  const file = path.join(policy.directories.state, "attempt-claimed.json");
  const bytes = Buffer.from(JSON.stringify({ schema: "gp.mac.acceptance-attempt.v1",
    runId: policy.manifest.runId, manifestSha256: policy.approvedDigest, claimedAt: now,
    status: "CLAIMED_NOT_EXECUTED", nativeExecution: false }) + "\n");
  let fd;
  try { fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600); }
  catch (e) { if (e.code === "EEXIST" || e.code === "ELOOP") refuse("ACCEPTANCE_ATTEMPT_ALREADY_CLAIMED"); throw e; }
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  const directoryFd = fs.openSync(policy.directories.state, fs.constants.O_RDONLY |
    fs.constants.O_NOFOLLOW | (fs.constants.O_DIRECTORY || 0));
  try {
    const s = fs.fstatSync(directoryFd);
    if (!s.isDirectory() || s.uid !== uid || (s.mode & 0o077)) refuse("UNSAFE_ACCEPTANCE_STATE_DIRECTORY");
    fs.fsyncSync(directoryFd);
  } finally { fs.closeSync(directoryFd); }
  // fsync/close failure leaves the claim in place; never recycle uncertain authority.
  return { status: "CLAIMED_NOT_EXECUTED", receiptSha256: digest(bytes), nativeLaunchAuthorized: false };
}
function classifyCompletion({ childExited, outputDrained, groupExitVerified, timedOut, ipcLost }) {
  if ([childExited, outputDrained, groupExitVerified, timedOut, ipcLost].some(v => typeof v !== "boolean"))
    refuse("INVALID_ACCEPTANCE_COMPLETION");
  if (!groupExitVerified) return { status: "CLEANUP_UNKNOWN", retryAuthorized: false };
  if (timedOut || ipcLost) return { status: "INTERRUPTED_GROUP_EXIT_VERIFIED", retryAuthorized: false };
  return { status: childExited && outputDrained ? "PROCESS_EXIT_VERIFIED" : "COMPLETION_UNKNOWN",
    retryAuthorized: false };
}
module.exports = { claimAttempt, classifyCompletion };
