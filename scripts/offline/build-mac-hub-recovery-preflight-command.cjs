"use strict";
const fs = require("node:fs"), path = require("node:path");
const zlib = require("node:zlib"), crypto = require("node:crypto");
function build({ catalog = false } = {}) {
  const bytes = Buffer.from(JSON.stringify({
    core: fs.readFileSync(path.join(__dirname, "mac-hub-local-db-preflight.cjs"), "utf8"),
    recovery: fs.readFileSync(path.join(__dirname,
      catalog ? "mac-hub-recovery-catalog.cjs" : "mac-hub-recovery-preflight.cjs"), "utf8")
  }));
  const packed = zlib.gzipSync(bytes).toString("base64");
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  if (!zlib.gunzipSync(Buffer.from(packed, "base64")).equals(bytes)) throw Error("Delivery mismatch");
  const script = `const packed = [
${packed.match(/.{1,200}/g).map(s => "  '" + s + "',").join("\n")}
].join('');
const bytes = require('node:zlib').gunzipSync(Buffer.from(packed, 'base64'));
if (require('node:crypto').createHash('sha256').update(bytes).digest('hex') !== '${digest}')
  throw Error('STOP: preflight checksum mismatch');
const sources = JSON.parse(bytes.toString('utf8'));
process.argv = [process.argv[0], 'gp-recovery-preflight'];
function load(text, req) {
  const m = { exports: {} };
  new Function('require', 'module', 'exports', text)(req, m, m.exports);
  return m.exports;
}
const core = load(sources.core, require);
const recovery = load(sources.recovery, name =>
  name === './mac-hub-local-db-preflight.cjs' ? core : require(name));
recovery.run().then(v => console.log(JSON.stringify(v, null, 2))).catch(recovery.reportFailure);`;
  const marker = catalog ? "GP_RECOVERY_CATALOG" : "GP_RECOVERY_CHECK";
  return { script, command: `node <<'${marker}'\n${script}\n${marker}\n`, digest };
}
if (require.main === module) console.log(build({ catalog: process.argv[2] === "catalog" }).command);
module.exports = { build };