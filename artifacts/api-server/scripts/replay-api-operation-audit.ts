import { pathToFileURL } from "node:url";
import { pool } from "@workspace/db";
import { replayApiOperations } from "../src/services/apiOperationJournal.js";

export async function replayApiAuditCommand(args: string[]) {
  if (args.length !== 2 || args[0] !== "--limit" || !/^(?:[1-9][0-9]?|100)$/.test(args[1]!)) {
    throw new Error("Usage: replay-api-operation-audit.ts --limit 1..100");
  }
  return replayApiOperations(Number(args[1]));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = await replayApiAuditCommand(process.argv.slice(2));
    console.log(JSON.stringify(report));
    if (report.failed || report.unfinished) process.exitCode = 1;
  } catch {
    console.error("API audit replay unavailable or arguments invalid; no successful recovery is claimed.");
    process.exitCode = 1;
  } finally { await pool.end(); }
}
