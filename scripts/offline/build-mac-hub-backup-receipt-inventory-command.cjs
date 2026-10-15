"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
function build(approvalBinding) {
  if (!approvalBinding || !["expectedClusterFingerprint", "expectedBoundDatabaseFingerprint"]
    .every(k => typeof approvalBinding[k] === "string" && /^[a-f0-9]{64}$/.test(approvalBinding[k])))
    throw Error("EXPECTED_SOURCE_FINGERPRINTS_REQUIRED");
  const source = fs.readFileSync(path.join(__dirname, "mac-hub-backup-receipt-inventory.cjs"), "utf8");
  const script = `const observer = {exports:{}};
(function(require,module,exports){
${source}
})(require,observer,observer.exports);
try { console.log(JSON.stringify(observer.exports.collect({approvalBinding:${JSON.stringify(approvalBinding)}}))); }
catch(error) { console.log(JSON.stringify(observer.exports.failure(error))); process.exitCode=1; }
`;
  const marker = "GP_BACKUP_RECEIPT_INVENTORY_READONLY";
  const command = `/usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin:/usr/sbin:/sbin" /opt/homebrew/opt/node@22/bin/node --input-type=commonjs <<'${marker}'\n${script}${marker}\n`;
  return { script, command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
module.exports = { build };
