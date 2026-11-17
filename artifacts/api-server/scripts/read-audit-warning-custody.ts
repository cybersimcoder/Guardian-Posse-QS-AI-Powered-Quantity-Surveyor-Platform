import { inspectCollectorWarningCustody, readCollectorWarningCustody } from "../src/services/auditWarningCustody.js";

const args = process.argv.slice(2);
if (args.length < 1 || args.length > 2) {
  console.error("Usage: read-audit-warning-custody.ts ABSOLUTE_PRIVATE_DIRECTORY [LIMIT_1_TO_1024|--status]");
  process.exitCode = 1;
} else {
  try {
    const result = args[1] === "--status" ? await inspectCollectorWarningCustody(args[0]!)
      : await readCollectorWarningCustody(args[0]!, args[1] === undefined ? 100 : Number(args[1]));
    console.log(JSON.stringify(result, null, 2));
  } catch {
    console.error("Warning custody readback unavailable or invalid; no complete retained record set is claimed.");
    process.exitCode = 1;
  }
}
