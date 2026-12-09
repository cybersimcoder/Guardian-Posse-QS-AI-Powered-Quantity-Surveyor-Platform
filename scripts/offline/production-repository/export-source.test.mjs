import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { eligible, unsafeContent, exportSource } from "./export-source.mjs";

test("approved Jacob artwork survives source export without admitting arbitrary desktop media", () => {
  for (const file of [
    "lib/brand-tokens/src/assets/jacob-introduce.webp",
    "lib/brand-tokens/src/assets/jacob-wave.webp",
    "desktop/lsoa-agent/src-renderer/assets/jacob-nuclear.webp",
  ]) {
    assert.equal(eligible(file), true, file);
  }
  assert.equal(eligible("desktop/lsoa-agent/src-renderer/assets/private.webp"), false);
  assert.equal(eligible("lib/brand-tokens/src/assets/unapproved.webp"), false);
});

test("defense build inputs are explicit source dependencies, not confidential report exports", () => {
  assert.equal(eligible("docs/defense/ai-escape-reconciliation.md"), true);
  assert.equal(eligible("docs/defense/qualification-manifest.json"), true);
  assert.equal(eligible("docs/defense/confidential-report.pdf"), false);
  assert.equal(eligible("docs/defense/original-relay-draft.docx"), false);
});

test("governance guides linked by the delivered manual survive source export without broadening private docs", () => {
  assert.equal(eligible("docs/deployment/GOVERNANCE_BASELINE_RECONCILIATION.md"), true);
  assert.equal(eligible("docs/deployment/CM_ATTEMPT_EVIDENCE_INSPECTION.md"), true);
  assert.equal(eligible("docs/deployment/private-assessment.md"), false);
  assert.equal(eligible("docs/deployment/private-assessment.pdf"), false);
});

test("maintained source gates exercise CM capture custody, rendered warnings and isolated PostgreSQL projections", () => {
  const core = fs.readFileSync(new URL("./test-core.sh", import.meta.url), "utf8");
  for (const entry of ["scripts/offline/test-cm-attempts.mjs", "src/lib/cm-attempt.warning.test.ts",
    "src/services/auditWarningCustody.test.ts", "src/lib/cm-request.test.ts",
    "src/pages/project/cm-vault.operation.test.tsx",
    "bash artifacts/api-server/scripts/test-guardian-governor-postgres.sh",
    "src/services/apiOperationJournal.postgres.test.ts"]) assert.ok(core.includes(entry), entry);
});

test("clean CI builds the SDK before tests that import its compiled entry", () => {
  const template = fs.readFileSync(fileURLToPath(new URL("./source-gates.workflow.yml", import.meta.url)), "utf8");
  const build = template.indexOf("run: pnpm --filter @guardian-posse/nucleus-sdk run build");
  const tests = template.indexOf("name: Offline, hosted-auth and Nucleus software workflow qualification");
  assert.ok(build >= 0 && tests > build, "SDK must be built before API tests; cached dist is not source delivery");
  assert.match(template, /name: Maintained Sovereign source build \(not release acceptance\)\n\s+env:\n\s+NODE_OPTIONS: "--max-old-space-size=4096"\n\s+run: pnpm run build:sovereign-source/);
});

test("source build shares the full release compile gate without waiving delivery checks", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../../../package.json", import.meta.url)));
  assert.ok(pkg.scripts["build:sovereign-release"].includes("pnpm run typecheck:libs"));
  assert.ok(pkg.scripts["build:sovereign-release"].endsWith("pnpm run sovereign:integrity && pnpm run sovereign:integrity:check"));
  assert.ok(pkg.scripts["build:sovereign-source"].startsWith("pnpm run test:mac-nucleus-build && "));
});

test("source policy includes codec, shared generated types, installers and branding", () => {
  for (const file of ["lib/nucleus-sdk/src/codec.ts", "lib/api-zod/src/generated/api.ts",
    "artifacts/api-server/src/middleware/offlineNucleusAuth.ts",
    "scripts/offline/install-mac-hub.sh", "native/gp-rtos/src/runtime.c",
    "scripts/offline/install-windows.ps1",
    "artifacts/guardian-qs/src/lib/verification/ontology/schedule.ttl",
    "artifacts/guardian-qs/src/lib/verification/shapes/dcma.ttl",
    "docs/offline-edition/INSTALLATION.md", "artifacts/guardian-qs/public/logo.png",
    ".agents/skills/sovereign-installation/references/native-build-regression-propagation.md"]) {
    assert.equal(eligible(file), true, file);
  }
});
test("full-Hub source includes the Grid PDF input and shared installation configuration", () => {
  assert.equal(eligible("docs/field-toolkit/verigate-howto.md"), false);
  assert.equal(eligible("config/hub-installation-contract.json"), true);
  assert.equal(eligible("artifacts/guardianposse-grid/src/assets/pen-test-use-case.png"), true);
  assert.equal(eligible("artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem"), true);
  assert.equal(eligible("artifacts/verified-legal-ai/public/private-key.pem"), false);
  for (const generated of ["field-toolkit/DAILY-OPERATOR-SOP.md",
    "field-toolkit/HUB-INSTALLATION-RUNBOOK.md", "field-toolkit/hub-workflow-checksums.json",
    "oscal/atombeam-cmmc-oscal.json"]) {
    assert.equal(eligible(`artifacts/guardianposse-grid/public/${generated}`), false);
  }
  const page = fs.readFileSync(new URL("../../../artifacts/guardianposse-grid/src/pages/NucleusFirstUseCase.tsx", import.meta.url), "utf8");
  assert.ok(page.includes('../assets/pen-test-use-case.png'));
  assert.ok(!page.includes('from "@assets/'));
});

test("uploads, history, host state, environment, keys and old media never qualify", () => {
  for (const file of ["attached_assets/customer.png", ".agents/memory/MEMORY.md",
    ".nucleus/codebook.json", "artifacts/api-server/dist/index.mjs",
    "scripts/offline/.env.offline", "deploy/private.pem", "release/receipt.json",
    "artifacts/guardian-qs/public/downloads/package.tgz", "../package.json",
    "/package.json", ".git/config", "docs/offline-edition/generated/observer.html"]) {
    assert.equal(eligible(file), false, file);
  }
});

test("native Swift source is transferable without admitting compiled apps or private state", () => {
  assert.equal(eligible("scripts/offline/core-release/native-app/GuardianPosseHub.swift"), true);
  assert.equal(eligible("scripts/offline/core-release/native-app/GuardianPosseHub"), false);
  assert.equal(eligible("scripts/offline/core-release/dist/GuardianPosseHub.swift"), false);
  assert.equal(eligible("scripts/offline/.guardian-posse/private.swift"), false);
});

test("credential heuristics refuse key bodies and live tokens, not token placeholders", () => {
  const header = "-".repeat(5) + "BEGIN PRIVATE KEY" + "-".repeat(5);
  assert.equal(unsafeContent(Buffer.from(`${header}\n${"A".repeat(64)}`)), true);
  assert.equal(unsafeContent(Buffer.from("ghp_" + "b".repeat(36))), true);
  assert.equal(unsafeContent(Buffer.from("//registry/:_authToken=actual-value")), true);
  assert.equal(unsafeContent(Buffer.from("//registry/:_authToken=${NPM_TOKEN}")), false);
  assert.equal(unsafeContent(Buffer.from("process.env.SESSION_SECRET")), false);
  assert.equal(unsafeContent(Buffer.from('process.env.TEST_PASSWORD = "fixture";')), false);
});

function fixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "gp-production-source-"));
  const root = path.join(base, "source");
  fs.mkdirSync(root);
  execFileSync("git", ["init", "-q"], { cwd: root });
  for (const [file, contents] of [
    ["package.json", '{"private":true}'],
    ["artifacts/api-server/src/app.ts", "export const candidate = true;"],
    ["scripts/offline/core-release/native-app/GuardianPosseHub.swift", "// Synthetic Swift source transfer fixture.\n"],
    [".env.offline", "DO_NOT_READ=private"],
    ["scripts/offline/production-repository/README.md", "# Candidate\n"],
    ["scripts/offline/production-repository/source-gates.workflow.yml", "name: Source gates\n"],
  ]) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), contents);
  }
  execFileSync("git", ["add", "-A"], { cwd: root });
  execFileSync("git", ["-c", "user.name=Source Test", "-c", "user.email=test@invalid",
    "commit", "-qm", "fixture"], { cwd: root });
  return { base, root, destination: path.join(base, "export") };
}

test("retired paths, nested retained copies and protected originals never qualify", () => {
  for (const file of ["artifacts/demo/public/DaRpA/proposal.md",
    "lib/copy/NeUrPaC-guide.md", "artifacts/demo/src/DARPA-Proposal.ts",
    "artifacts/demo/retained/source/index.ts", "testbed/nucleus-harness/out/telemetry.jsonl",
    "patent-filing/inventions/PCM-GEOMETRIC-NEURPAC-INTERNAL.md"]) {
    assert.equal(eligible(file), false, file);
  }
  assert.equal(eligible("lib/nucleus-pcm/src/index.ts"), true);
});

test("renamed retired content is rejected before any export directory is created", () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "artifacts/api-server/src/app.ts"),
      'export const retired = "NeurPac";');
    assert.throws(() => exportSource(f.root, f.destination, []));
    assert.equal(fs.existsSync(f.destination), false);
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test("export is inventoried, excludes a tracked environment file, and refuses overwrite", t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  const result = exportSource(f.root, f.destination, []);
  assert.equal(result.status, "SOURCE_CANDIDATE_NOT_PRODUCTION_QUALIFIED");
  assert.equal(fs.existsSync(path.join(f.destination, ".env.offline")), false);
  assert.equal(fs.existsSync(path.join(f.destination, ".git")), false);
  assert.equal(fs.readFileSync(path.join(f.destination, "scripts/offline/core-release/native-app/GuardianPosseHub.swift"), "utf8"),
    "// Synthetic Swift source transfer fixture.\n");
  const manifest = JSON.parse(fs.readFileSync(path.join(f.destination, "source-manifest.json")));
  assert.equal(manifest.gates.productionReady, false);
  assert.equal(manifest.files.length, result.files);
  assert.equal(fs.existsSync(path.join(f.destination, ".github/workflows/production-source.yml")), false);
  assert.ok(manifest.files.some(file => file.path === "scripts/offline/production-repository/source-gates.workflow.yml"));
  assert.equal(manifest.automation.status, "REVIEW_ONLY_NOT_ENABLED");
  assert.throws(() => exportSource(f.root, f.destination, []), /DESTINATION_MUST_BE_NEW/);
});

test("unsafe content fails before creating a destination", t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  fs.writeFileSync(path.join(f.root, "artifacts/api-server/src/app.ts"), "ghp_" + "c".repeat(36));
  assert.throws(() => exportSource(f.root, f.destination, []), /CONTENT_REVIEW_REQUIRED/);
  assert.equal(fs.existsSync(f.destination), false);
});

test("explicit workflow inclusion hashes enabled automation without claiming execution", t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.base, { recursive: true, force: true }));
  exportSource(f.root, f.destination, [], { includeWorkflow: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(f.destination, "source-manifest.json")));
  assert.equal(manifest.automation.status, "WORKFLOW_INCLUDED_EXECUTION_NOT_VERIFIED");
  assert.ok(manifest.files.some(f => f.path === ".github/workflows/production-source.yml"));
  assert.equal(manifest.gates.productionReady, false);
});
