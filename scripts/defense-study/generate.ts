import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildDefenseStudyPlan, renderDefenseStudyCards } from "./testPlan";

const root = resolve(import.meta.dirname, "../..");
const modelPath = "artifacts/guardianposse-grid/src/pages/defenseCaseModel.ts";
const modelDigest = createHash("sha256").update(readFileSync(resolve(root, modelPath))).digest("hex");
const plan = buildDefenseStudyPlan();
mkdirSync(resolve(root, "docs/security"), { recursive: true });
writeFileSync(resolve(root, "docs/security/pi-fleet-defense-study-test-plan.json"), JSON.stringify({
  sourceModel: modelPath,
  sourceModelSha256: modelDigest,
  digestIsNotSignature: true,
  ...plan,
}, null, 2) + "\n");
writeFileSync(resolve(root, "docs/security/pi-fleet-defense-study-test-cards.md"),
  renderDefenseStudyCards(plan) +
  `\nSource-model SHA-256: ${modelDigest}. This links the plan to source bytes; it is not a signature or verification of an installed deployment.\n`);
console.log(`Generated ${plan.cases.length} model-aligned cards; all cases NOT_RUN; no traffic or actions.`);