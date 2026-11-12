import { pathToFileURL } from "node:url";
import { pool } from "@workspace/db";
import { cleanupInterruptedAirUploads } from "../src/services/airMonitoringCleanup.js";

export async function main(args: string[]) {
  if (args.includes("--help")) {
    process.stdout.write("Privileged host maintenance; dry-run unless --apply is explicitly supplied.\nUsage: pnpm --filter @workspace/api-server run air-monitoring:cleanup -- --project-id=N [--older-than-hours=24] [--limit=50] [--apply]\nApply deletes only expired, unretained staging/pending bytes, retaining DB tombstones. No saved reports or final hosted originals are deleted.\n");
    return;
  }
  const flags = new Map<string, string>();
  for (const arg of args.filter(a => a !== "--")) {
    const match = /^--(project-id|older-than-hours|limit)=(\d+)$/.exec(arg);
    if (match) { if (flags.has(match[1]!)) throw new Error("Duplicate argument."); flags.set(match[1]!, match[2]!); }
    else if (arg === "--apply") flags.set("apply", "true");
    else throw new Error("Unknown maintenance argument.");
  }
  if (!flags.has("project-id")) throw new Error("An explicit project ID is required; there is no installation-wide sweep.");
  const result = await cleanupInterruptedAirUploads({ projectId: Number(flags.get("project-id")), apply: flags.has("apply"),
    olderThanHours: Number(flags.get("older-than-hours") ?? 24), limit: Number(flags.get("limit") ?? 50) });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.results.some(r => r.outcome === "failed" || r.outcome === "protected")) process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => {
    process.stderr.write("Air-monitoring cleanup could not be confirmed. Inspect saved status and retry the dry-run; no broad deletion was attempted.\n");
    process.exitCode = 1;
  }).finally(async () => { await pool.end(); });
}
