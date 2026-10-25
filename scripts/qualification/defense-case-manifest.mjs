import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const paths = [
  "artifacts/api-server/src/services/aiEscapeSimulation.ts",
  "artifacts/api-server/scripts/api-build-input-digest.ts",
  "artifacts/api-server/src/enclave/egressGuard.ts",
  "artifacts/api-server/src/lib/ssrfGuard.ts",
  "artifacts/api-server/src/routes/ai-escape-pentest.ts",
  "artifacts/api-server/src/scripts/run-ai-escape-replay.ts",
  "artifacts/api-server/src/services/aiEscapeSimulation.policy-denial.test.ts",
  "artifacts/api-server/src/services/aiEscapeSimulation.isolation.test.ts",
  "artifacts/api-server/src/routes/ai-escape-pentest.auth.integration.test.ts",
  "artifacts/api-server/src/routes/ai-escape-pentest.persistence.test.ts",
  "artifacts/guardianposse-grid/src/pages/DefenseTestProcedure.tsx",
  "artifacts/guardianposse-grid/src/pages/DefenseRecordedChecks.tsx",
  "artifacts/guardianposse-grid/src/pages/defenseRecordedApi.ts",
  "artifacts/guardianposse-grid/src/pages/DefenseTestProcedure.test.tsx",
  "artifacts/guardianposse-grid/src/pages/defenseRecordedApi.test.ts",
  "scripts/qualification/defense-case-manifest.mjs",
  "scripts/qualification/defense-case-manifest.test.mjs",
  "scripts/qualification/defense-case-checks.sh",
  "artifacts/guardianposse-grid/src/lib/api.ts",
  "artifacts/guardianposse-grid/src/lib/api.test.ts",
  "lib/api-client-react/src/local-operator.ts",
  "docs/defense/ai-escape-reconciliation.md",
].sort();
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const files = paths.map(path => ({ path, sha256: sha256(readFileSync(resolve(root, path))) }));
const manifest = {
  schema: "gp.defense-test-source.v1",
  sourceSha256: sha256(JSON.stringify(files)),
  files,
  scope: "Declared source bytes only; not a signature, runtime measurement, test result or production-run receipt.",
};
const destination = resolve(root, "docs/defense/qualification-manifest.json");
const expected = JSON.stringify(manifest, null, 2) + "\n";
if (process.argv[2] === "--write") {
  writeFileSync(destination, expected);
  console.log(`Defense test source manifest generated: ${manifest.sourceSha256}`);
} else if (process.argv[2] === "--check") {
  if (readFileSync(destination, "utf8") !== expected) throw Error("Defense source manifest is stale. Regenerate and requalify before publishing.");
  console.log(`Defense test source manifest matches: ${manifest.sourceSha256}`);
} else {
  throw Error("Usage: node scripts/qualification/defense-case-manifest.mjs --write|--check");
}
