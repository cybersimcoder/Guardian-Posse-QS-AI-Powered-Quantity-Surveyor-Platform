import { readCollectorWarningCustody } from "../src/services/auditWarningCustody.js";

const args = process.argv.slice(2);
if (args.length < 1 || args.length > 2) {
  console.error("Usage: read-audit-warning-custody.ts ABSOLUTE_PRIVATE_DIRECTORY [LIMIT_1_TO_1024]");
  process.exitCode = 1;
} else {
  try {
    console.log(JSON.stringify(await readCollectorWarningCustody(args[0]!, args[1] === undefined ? 100 : Number(args[1])), null, 2));
  } catch {
    console.error("Warning custody readback unavailable or invalid; no complete retained record set is claimed.");
    process.exitCode = 1;
  }
}
