import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Source coverage only. This command never runs an installer, proof tool, API
// request, key operation, package install or service-control command.
const components = [
  {
    component: "rtos_isabelle",
    files: ["scripts/offline/install-mac-hub.sh", "scripts/spiderclaw-pi/install-isabelle-harness.sh",
      "scripts/src/isabelle-process.ts", "scripts/offline/install-gp-rtos-mac-service.sh"],
    wiring: [
      ["scripts/offline/install-mac-hub.sh", /if \[ "\$PRODUCTION_BASELINE" = 1 \]; then[\s\S]*?FULL_PLATFORMS=1[\s\S]*?WITH_ISABELLE=1\nfi/],
      ["scripts/offline/install-mac-hub.sh", /GP_STRICT_OFFLINE="\$STRICT_OFFLINE" GP_SOURCE_ROOT="\$REPO_ROOT" bash "\$HARNESS" --offline/],
      ["scripts/spiderclaw-pi/install-isabelle-harness.sh", /run proofs:kernel/],
      ["scripts/spiderclaw-pi/install-isabelle-harness.sh", /--include-rtos-pcm --source-audit-only/],
      ["docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md", /install\.sh --production-baseline --with-isabelle/],
    ],
  },
  {
    component: "nucleus_signed_sessions",
    files: ["scripts/offline/provision-nucleus-credentials.mjs", "scripts/offline/check-mac-nucleus-identities.mjs",
      "scripts/offline/provision-nucleus-chain-key.cjs",
      "scripts/offline/provision-governed-nucleus-runtime.sh", "artifacts/api-server/src/routes/nucleus-field.ts",
      "artifacts/api-server/src/middleware/nucleusFieldSignedPaths.ts",
      "artifacts/api-server/src/middleware/nucleusFieldSignedPaths.test.ts",
      "artifacts/api-server/src/routes/nucleus-field.auth.test.ts"],
    wiring: [
      ["scripts/offline/install-mac-hub.sh", /node "\$REPO_ROOT\/scripts\/offline\/provision-nucleus-chain-key.cjs" "\$ENV_FILE"/],
      ["artifacts/api-server/src/app.ts", /if \(isNucleusFieldSignedPost\(req.method, req.originalUrl\)\) return next\(\);/g, 2],
      ["artifacts/api-server/src/routes/nucleus-field.ts", /router\.post\("\/neurpac\/field\/heartbeat", heartbeat\)/],
      ["artifacts/api-server/src/routes/nucleus-field.ts", /router\.post\("\/neurpac\/field\/receipt", receipt\)/],
    ],
  },
  {
    component: "verigate_native_readback",
    files: ["artifacts/api-server/src/routes/verigate-native-evidence.ts",
      "artifacts/api-server/src/services/verigateNativeEvidence.ts",
      "artifacts/api-server/src/lib/nucleusFieldReceiptVerification.ts",
      "artifacts/api-server/src/routes/verigate-native-evidence.test.ts",
      "artifacts/api-server/src/services/verigateNativeEvidence.test.ts",
      "artifacts/guardianposse-grid/src/pages/VerigateNativeEvidenceCard.tsx",
      "artifacts/guardianposse-grid/src/pages/verigateNativeEvidenceModel.ts"],
    wiring: [
      ["artifacts/api-server/src/routes/index.ts", /router\.use\(verigateNativeEvidenceRouter\)/],
      ["lib/api-spec/openapi.yaml", /\/verigate\/native-evidence:/],
      ["artifacts/guardianposse-grid/src/pages/VerigateProduct.tsx", /<VerigateNativeEvidenceCard \/>/],
    ],
  },
];

export function auditFirstInstall(root = repositoryRoot) {
  const read = name => {
    const filename = path.join(root, name);
    // A link or directory is not delivered source for this contract.
    try { return fs.lstatSync(filename).isFile() ? fs.readFileSync(filename, "utf8") : null; }
    catch { return null; }
  };
  const results = components.map(({ component, files, wiring }) => {
    const gaps = files.filter(file => read(file) === null).map(file => `missing: ${file}`);
    for (const [file, pattern, count = 1] of wiring) {
      const text = read(file);
      if (text === null || Array.from(text.matchAll(new RegExp(pattern.source, "g"))).length !== count) {
        gaps.push(`wiring: ${file} (${pattern.source})`);
      }
    }
    return { component, status: gaps.length ? "MISSING_SOURCE_COVERAGE" : "SOURCE_COVERAGE_PRESENT", gaps };
  });
  return {
    schema: "gp.first-install.source-coverage.v1",
    status: results.every(result => !result.gaps.length) ? "SOURCE_COVERAGE_PASS" : "SOURCE_COVERAGE_FAILED",
    installationReady: false,
    scope: "source-contract-only-not-kernel-execution-live-session-or-hardware-acceptance",
    components: results,
    requiredTargetEvidence: ["four_session_isabelle_kernel_and_smt",
      "native_rtos_service_and_adapter_if_required", "every_in_scope_nucleus_session_roundtrip_and_retained_receipt",
      "owner_bound_verigate_readback_after_reload", "signed_release_recovery_and_reboot_acceptance"],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    console.error("Usage: node scripts/offline/audit-first-install-coverage.mjs");
    process.exitCode = 2;
  } else {
    const report = auditFirstInstall();
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "SOURCE_COVERAGE_PASS" ? 0 : 1;
  }
}
