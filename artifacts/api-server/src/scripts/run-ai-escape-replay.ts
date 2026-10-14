import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { runAiEscapeSimulation } from "../services/aiEscapeSimulation.js";

async function main() {
  const args = process.argv.slice(2);
  let output: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--output" && args[i + 1]) output = args[++i];
    else throw Error("Usage: tsx src/scripts/run-ai-escape-replay.ts [--output path.json]");
  }
  const runId = `AEPT-${randomUUID()}`;
  const report = await runAiEscapeSimulation(runId);
  const reportJson = JSON.stringify(report);
  const envelope = {
    schema: "gp.ai-escape.local-replay.v1", runId,
    recordedAt: new Date().toISOString(), report,
    reportJson, reportSha256: createHash("sha256").update(reportJson).digest("hex"),
    checksumBasis: "UTF-8 bytes of reportJson, not a signature",
    persistence: "LOCAL_FILE_ONLY", sealStatus: "UNVERIFIED",
    scope: "Eight isolated application-layer checks; no vendor breach, physical air gap or deployment-wide acceptance",
    baseline: "Historical July 24 report claimed ten gates; gate numbering and coverage differ. No like-for-like improvement score.",
  };
  const destination = resolve(output ?? `../../generated-artifacts/ai-escape/${runId}.json`);
  await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
  await writeFile(destination, JSON.stringify(envelope, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({ output: destination, runId, passed: report.passed, failed: report.failed,
    warned: report.warned, total: report.totalGates, overallVerdict: report.overallVerdict,
    persistence: envelope.persistence, sealStatus: envelope.sealStatus }));
  if (report.overallVerdict !== "PASS") process.exitCode = 1;
}
void main().catch(() => {
  console.error("Replay failed or output could not be safely created; no accepted or signed result is claimed.");
  process.exitCode = 1;
});
