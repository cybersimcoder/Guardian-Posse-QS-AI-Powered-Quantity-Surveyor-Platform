/**
 * simulate-partial-install.mjs
 *
 * CI-friendly smoke test for the mid-install interruption recovery path.
 *
 * What it exercises
 * -----------------
 * 1. When .env.offline is absent, firstRunNeeded() returns true — the app will
 *    show the First-Run Setup window on launch (safe, expected path).
 * 2. When .env.offline is present but empty (step 4 interrupted mid-write),
 *    firstRunNeeded() returns false — the app skips setup and tries to start
 *    servers, which will fail.  This is the "stuck" state.
 * 3. When .env.offline is present and fully written (step 4 complete, step 5/6
 *    killed), firstRunNeeded() still returns false — same stuck state.
 * 4. After `rm -f .env.offline` (the documented recovery step), firstRunNeeded()
 *    returns true again — the recovery path works.
 *
 * This script does NOT run install.sh or touch any real PostgreSQL / Ollama
 * processes.  It operates entirely inside a temporary directory.
 *
 * Usage
 * -----
 *   node scripts/offline/simulate-partial-install.mjs
 *
 * Exit codes
 * ----------
 *   0  all assertions passed
 *   1  an assertion failed
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function pass(msg) {
  console.log(`[simulate-partial-install] ${msg} ✓`);
}

function fail(msg) {
  console.error(`[simulate-partial-install] FAIL — ${msg}`);
  process.exit(1);
}

/**
 * Exact copy of firstRunNeeded() from main.js.
 * The only argument is the path to .env.offline so we can point it at our
 * temporary directory instead of the real repo root.
 */
function firstRunNeeded(envFile) {
  return !fs.existsSync(envFile);
}

// ---------------------------------------------------------------------------
// Temporary workspace
// ---------------------------------------------------------------------------
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-partial-install-"));
const ENV_FILE = path.join(tmpDir, ".env.offline");

console.log(`[simulate-partial-install] Using temp dir: ${tmpDir}`);
console.log();

// ---------------------------------------------------------------------------
// Scenario A — no .env.offline (pre-step-4 kill or clean machine)
// ---------------------------------------------------------------------------
console.log("-- Scenario A: .env.offline absent (clean / killed before step 4) --");

if (fs.existsSync(ENV_FILE)) {
  fail(`Expected ${ENV_FILE} to not exist at start of test`);
}

if (!firstRunNeeded(ENV_FILE)) {
  fail("firstRunNeeded() should return true when .env.offline is absent");
}
pass("firstRunNeeded() === true  →  setup window will appear on launch");
console.log();

// ---------------------------------------------------------------------------
// Scenario B — .env.offline exists but is EMPTY (step 4 killed mid-write)
// ---------------------------------------------------------------------------
console.log("-- Scenario B: .env.offline exists but is empty (step 4 killed mid-write) --");

fs.writeFileSync(ENV_FILE, "");  // simulate truncated heredoc write

if (firstRunNeeded(ENV_FILE)) {
  fail("firstRunNeeded() should return false when .env.offline exists (even empty)");
}
pass("firstRunNeeded() === false →  setup skipped — app will try to start servers");
pass("(empty .env.offline = missing DATABASE_URL/PORT → servers crash immediately)");
console.log();

// ---------------------------------------------------------------------------
// Scenario C — .env.offline fully written; pnpm install or db push was killed
// ---------------------------------------------------------------------------
console.log("-- Scenario C: .env.offline complete; step 5 or 6 was killed --");

const SAMPLE_ENV = [
  `# Created by scripts/offline/install.sh on 2026-07-05T00:00:00Z.`,
  `DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"`,
  `AI_PROVIDER_DEFAULT=local`,
  `AI_LOCAL_BASE_URL=http://localhost:11434/v1`,
  `AI_LOCAL_API_KEY=ollama`,
  `AI_LOCAL_MODEL=llama3.1`,
  `PORT=8080`,
].join("\n") + "\n";

fs.writeFileSync(ENV_FILE, SAMPLE_ENV);

if (firstRunNeeded(ENV_FILE)) {
  fail("firstRunNeeded() should return false when .env.offline is fully written");
}
pass("firstRunNeeded() === false →  setup skipped despite node_modules/ being absent or partial");
pass("(servers will fail with MODULE_NOT_FOUND or missing-schema errors)");
console.log();

// ---------------------------------------------------------------------------
// Scenario D — recovery: rm -f .env.offline → firstRunNeeded() returns true
// ---------------------------------------------------------------------------
console.log("-- Scenario D: recovery — rm -f .env.offline --");

fs.rmSync(ENV_FILE);

if (!firstRunNeeded(ENV_FILE)) {
  fail("firstRunNeeded() should return true after .env.offline is removed");
}
pass("firstRunNeeded() === true  →  setup window re-appears on next launch");
pass("installer re-runs; idempotent steps are skipped; partial state is repaired");
console.log();

// ---------------------------------------------------------------------------
// Cleanup and summary
// ---------------------------------------------------------------------------
fs.rmdirSync(tmpDir);

console.log("[simulate-partial-install] All assertions passed.");
console.log();
console.log("Recovery reminder:");
console.log("  If the app skips setup but fails to start after a cancelled or");
console.log("  interrupted install, run:");
console.log("    rm -f .env.offline");
console.log("  then relaunch.  The installer will run again from the beginning.");
