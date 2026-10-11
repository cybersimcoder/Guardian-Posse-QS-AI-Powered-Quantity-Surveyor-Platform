"use strict";
const fs = require("node:fs");
// Keep a failed exclusive output for inspection, but never leave it looking
// byte-complete after an observed write/chmod/fsync failure. No unlink or retry.
function writeLauncherExclusively(output, script) {
  const length = Buffer.byteLength(script);
  if (!length || !script.endsWith("\n")) throw Error("STOP: invalid launcher bytes");
  const fd = fs.openSync(output, "wx", 0o600);
  try {
    fs.writeFileSync(fd, script);
    fs.fchmodSync(fd, 0o700);
    fs.fsyncSync(fd);
  } catch (error) {
    try {
      // Preserve partial bytes. A complete-looking failed write loses only its
      // final newline, ensuring exact-byte admission fails on a later attempt.
      if (fs.fstatSync(fd).size >= length) fs.ftruncateSync(fd, length - 1);
    } catch {
      error.message += "; output invalidation unconfirmed: quarantine stage";
      error.quarantineStage = true;
    }
    throw error;
  } finally { fs.closeSync(fd); }
}
module.exports = { writeLauncherExclusively };
