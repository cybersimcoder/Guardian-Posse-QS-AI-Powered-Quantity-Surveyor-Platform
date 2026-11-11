"use strict";
// Test-only injection: caller must set up its disposable fixture first.
const fs = require("node:fs"), assert = require("node:assert/strict");
function failLauncherWrite(phase, action) {
  const originals = { writeFileSync: fs.writeFileSync, fchmodSync: fs.fchmodSync, fsyncSync: fs.fsyncSync };
  const method = { write: "writeFileSync", chmod: "fchmodSync", fsync: "fsyncSync" }[phase];
  let injected = false;
  try {
    fs[method] = function(...args) {
      if (!injected && Number.isInteger(args[0])) {
        injected = true;
        if (phase === "write") originals.writeFileSync(args[0], "# PARTIAL OUTPUT\n");
        throw Object.assign(Error("INJECTED_" + phase), { code: "EIO" });
      }
      return originals[method](...args);
    };
    assert.throws(action, new RegExp("INJECTED_" + phase));
    assert.equal(injected, true);
  } finally { Object.assign(fs, originals); }
}
module.exports = { failLauncherWrite };
