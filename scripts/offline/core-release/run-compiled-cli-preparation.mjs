#!/usr/bin/env node
// Future exact-command entry. No runtime bypass or application execution.
import { pathToFileURL } from "node:url";
import path from "node:path";
import { main } from "./compiled-cli-copy-preparation.mjs";
import { trackedPreparationRunner } from "./tracked-preparation-runner.mjs";

export async function runReviewedPreparation(args) {
  const runner = trackedPreparationRunner();
  const stop = () => runner.abort();
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  try {
    const result = await main(args, { run: runner.run });
    if (runner.aborted) throw Error("PREPARATION_ABORTED");
    return result;
  } finally {
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(await runReviewedPreparation(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("REVIEWED_PREPARATION_REFUSED: preserve inputs/output and inspect the private receipt.");
    process.exitCode = 1;
  }
}
