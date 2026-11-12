"use strict";
// A bounded Linux fixture helper. No application, shell, package manager or native sandbox.
const { runFixtureChildRequest } = require("./probe-fixtures.cjs");
async function main() {
  if (process.platform !== "linux" || process.argv.length !== 3 || process.argv[2] !== "--workspace-fixture-child")
    throw Object.assign(Error("NATIVE_PROBE_EXECUTION_NOT_APPROVED"), { code: "NATIVE_PROBE_EXECUTION_NOT_APPROVED" });
  const chunks = []; let count = 0;
  const timer = setTimeout(() => process.exit(21), 2500);
  try {
    for await (const chunk of process.stdin) {
      count += chunk.length;
      if (count > 4096) throw Object.assign(Error("limit"), { code: "PROBE_CHILD_INPUT_LIMIT" });
      chunks.push(chunk);
    }
    const result = await runFixtureChildRequest(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    process.stdout.write(JSON.stringify(result) + "\n");
  } finally { clearTimeout(timer); }
}
if (require.main === module) main().catch(error => {
  const code = /^[A-Z][A-Z0-9_]{0,63}$/.test(error.code || "") ? error.code : "PROBE_CHILD_REFUSED";
  process.stdout.write(JSON.stringify({ status: "REFUSED", reason: code, nativeAuthority: false }) + "\n");
  process.exitCode = 20;
});
module.exports = { main };
