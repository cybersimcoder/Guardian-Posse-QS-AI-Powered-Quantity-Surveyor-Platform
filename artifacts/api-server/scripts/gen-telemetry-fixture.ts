#!/usr/bin/env tsx
/**
 * Sync the web-served telemetry fixture from its canonical harness run.
 *
 * The public download served at /guardianposse-grid/testbed/pcm-telemetry.jsonl
 * MUST be byte-identical to a real, frozen harness run. The harness stamps each
 * record with wall-clock time and a timestamped run_id, so its output is NOT
 * reproducible across runs — we therefore PIN one committed run as canonical and
 * mirror it, rather than regenerating on demand.
 *
 * To freeze a NEW run: run the harness, copy its out/telemetry-run-*.jsonl into
 * testbed/nucleus-harness/out/, update CANONICAL below, then re-run this script
 * and commit BOTH files. The drift guard (verigateTelemetryFixture.drift.test.ts)
 * fails CI if the public copy ever diverges from CANONICAL.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "../../..");

const CANONICAL = resolve(
  ROOT,
  "testbed/nucleus-harness/out/telemetry-run-20260601-180945.jsonl",
);
const PUBLIC_COPY = resolve(
  ROOT,
  "artifacts/guardianposse-grid/public/testbed/pcm-telemetry.jsonl",
);

const sha256 = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");

const src = readFileSync(CANONICAL, "utf8");
const lines = src.split("\n").filter((l) => l.trim().length > 0);

// Sanity: every line must be a JSON telemetry record (fail loud on garbage).
lines.forEach((line, i) => {
  try {
    JSON.parse(line);
  } catch {
    throw new Error(`canonical telemetry line ${i + 1} is not valid JSON`);
  }
});

writeFileSync(PUBLIC_COPY, src);
console.log(`telemetry fixture synced: ${lines.length} records`);
console.log(`  canonical : ${CANONICAL}`);
console.log(`  public    : ${PUBLIC_COPY}`);
console.log(`  sha256    : ${sha256(src)}`);
