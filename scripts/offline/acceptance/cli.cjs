"use strict";
const { nativeAdmissionStatus, refuseNativeExecution } = require("./profile.cjs");
function main(args = process.argv.slice(2), output = s => process.stdout.write(s + "\n")) {
  if (args.length === 1 && args[0] === "--probe-status") {
    output(JSON.stringify(require("./probe-preparation.cjs").probePreparationStatus())); return 0;
  }
  if (args.includes("--run-probes")) require("./probe-preparation.cjs").refuseNativeProbeExecution();
  if (args.length === 1 && args[0] === "--status") {
    output(JSON.stringify({ schema: "gp.mac.acceptance-preparation.v1", ...nativeAdmissionStatus(),
      sourcePreparationOnly: true, databaseContacted: false, servicesChanged: false }));
    return 0;
  }
  // No --run, --force, approval JSON or alleged qualification receipt bypass.
  if (args.includes("--run")) refuseNativeExecution();
  throw Object.assign(Error("ACCEPTANCE_STATUS_ONLY_NO_EXECUTION"), { code: "ACCEPTANCE_STATUS_ONLY_NO_EXECUTION" });
}
if (require.main === module) {
  try { process.exitCode = main(); }
  catch (e) {
    process.stdout.write(JSON.stringify({ status: "REFUSED", reason: /^[A-Z_]+$/.test(e.code || "") ? e.code : "PREPARATION_FAILED",
      applicationStarted: false, databaseContacted: false, servicesChanged: false, productionReady: false }) + "\n");
    process.exitCode = 20;
  }
}
module.exports = { main };
