import path from "path";
import { fileURLToPath } from "url";
import { build as esbuild } from "esbuild";
import { rm, readFile, writeFile, mkdir } from "fs/promises";
import { generateVerifierAssets } from "./scripts/gen-verifier-assets.js";
import { generateVerifierSignature } from "./scripts/gen-verifier-signature.js";
import { assertApiBuildInputsUnchanged, computeApiBuildInputDigest } from "./scripts/api-build-input-digest.js";
import { createEnrollmentKit } from "./src/routes/pi-enrollment-kit-assets.js";
import { execFileSync } from "node:child_process";
import { assertRuntimeImportContract } from "./scripts/runtime-import-contract.mjs";
import { buildPi1Governance } from "./scripts/build-pi1-governance.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// server deps to bundle to reduce openat(2) syscalls
// which helps cold start times without risking some
// packages that are not bundle compatible
const allowlist = [
  "@google/generative-ai",
  "@e965/xlsx",
  "axios",
  "connect-pg-simple",
  "cors",
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
  "exceljs",
  "express",
  "express-rate-limit",
  "express-session",
  "httpxy",
  "jsonwebtoken",
  "memorystore",
  "multer",
  "nanoid",
  "nodemailer",
  "openai",
  "pg",
  "passport",
  "passport-local",
  "stripe",
  "uuid",
  "ws",
  "zod",
  "zod-validation-error",
];

// Packages that must always be treated as external (resolved at runtime).
// Native drivers remain external; the pure-JavaScript pg driver is bundled so
// the shared API does not depend on a pnpm workspace symlink in production.
// @aws-sdk/client-s3 is an optional runtime require inside unzipper@0.12.5.
const alwaysExternal = ["@aws-sdk/client-s3"];

async function buildAll() {
  const distDir = path.resolve(__dirname, "dist");
  const workspaceRoot = path.resolve(__dirname, "../..");
  execFileSync(process.execPath, ["scripts/generate-pi-desktop-assets.mjs"], {
    cwd: workspaceRoot, stdio: "inherit",
  });
  // Do not ship a stale declared-source fingerprint.
  execFileSync(process.execPath, ["scripts/qualification/defense-case-manifest.mjs", "--check"], {
    cwd: workspaceRoot, stdio: "inherit",
  });
  await rm(distDir, { recursive: true, force: true });

  // Prestep: refresh the embedded offline-verifier copies from their source of
  // truth so the audit-pack download can never ship a stale verifier, even if
  // someone forgot to re-run the manual codegen. The drift test is the backstop.
  console.log("refreshing embedded offline verifiers...");
  const assets = generateVerifierAssets();
  console.log(
    `  verify-bundle.html  ${assets.html.bytes} bytes  sha256 ${assets.html.sha256.slice(0, 16)}…`,
  );
  console.log(
    `  verify-bundle.mjs   ${assets.mjs.bytes} bytes  sha256 ${assets.mjs.sha256.slice(0, 16)}…`,
  );

  // Prestep: re-sign the canonical verifier hash list so the committed detached
  // signature always covers the bytes just embedded above. Signing needs the
  // private key (env VERIFIER_HASHES_SIGNING_KEY), which lives only in the
  // dev/build environment — in production the key is absent, so this is a no-op
  // and the committed signature is served as-is. Never throws on a missing key.
  const sig = generateVerifierSignature([
    { file: "verify-bundle.html", sha256: assets.html.sha256 },
    { file: "verify-bundle.mjs", sha256: assets.mjs.sha256 },
  ]);
  console.log(
    sig.signed
      ? `  verifier-hashes signature refreshed (key id ${sig.keyId?.slice(0, 16)}…)`
      : `  verifier-hashes signature left as-is (${sig.reason})`,
  );

  // Validate and stage the fixed Pi enrollment sources before bundling. Runtime
  // only reads these dist assets; it never falls back to the repository tree.
  const inputDigest = computeApiBuildInputDigest(workspaceRoot);
  const piSourceDir = path.join(workspaceRoot, "scripts", "pi-telemetry");
  const piAgent = await readFile(path.join(piSourceDir, "pi-fleet-agent.mjs"), "utf-8");
  const piInstaller = await readFile(path.join(piSourceDir, "install-pi-fleet-agent.sh"), "utf-8");
  createEnrollmentKit(piAgent, piInstaller);

  console.log("building server...");
  const pkgPath = path.resolve(__dirname, "package.json");
  const pkg = JSON.parse(await readFile(pkgPath, "utf-8"));
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = allDeps.filter(
    (dep) =>
      !allowlist.includes(dep) &&
      !(pkg.dependencies?.[dep]?.startsWith("workspace:")),
  );

  // CRITICAL — code splitting preserves the index.ts bootstrap guarantee.
  //
  // index.ts binds the HTTP port FIRST (eager-importing only `node:http`), then
  // dynamically imports the heavy application graph. In a single-file ESM bundle
  // (`outfile` + no splitting) that guarantee is silently DESTROYED: ESM `import`
  // statements for external packages cannot be deferred, so esbuild hoists every
  // transitive external of the dynamically-imported app (sharp, mssql, mysql2,
  // imapflow, twilio, @google-cloud/storage, @clerk/express, …) to the TOP of
  // index.mjs. Node then eagerly evaluates all of them — including slow native
  // module init — BEFORE `server.listen()` runs. On a cold autoscale instance that
  // pushes the port open past the startup probe's timeout → "required port was
  // never opened" (detected=0), even though nothing actually crashed.
  //
  // With `splitting: true` + `outdir`, esbuild emits a minimal entry chunk
  // (dist/index.mjs) whose only eager imports are what index.ts itself references
  // at top level (node:http), and pushes the app graph + its external imports into
  // lazy chunks that load only when the dynamic `import()` runs — i.e. AFTER the
  // port is already open. The run command (`node dist/index.mjs`) is unchanged.
  const result = await esbuild({
    metafile: true,
    entryPoints: {
      index: path.resolve(__dirname, "src/index.ts"),
      aiEscapeSimulationWorker: path.resolve(__dirname, "src/services/aiEscapeSimulationWorker.ts"),
      approveObserverRecovery: path.resolve(__dirname, "src/cli/approveObserverRecovery.ts"),
    },
    platform: "node",
    bundle: true,
    format: "esm",
    splitting: true,
    outdir: distDir,
    // Keep entry points and split chunks at dist root beside the fixed assets.
    chunkNames: "chunk-[hash]",
    outExtension: { ".js": ".mjs" },
    banner: {
      js: [
        `import { createRequire } from 'module';`,
        `import { fileURLToPath as __fileURLToPath } from 'url';`,
        `import { dirname as __dirname2 } from 'path';`,
        `const require = createRequire(import.meta.url);`,
        `const __filename = __fileURLToPath(import.meta.url);`,
        `const __dirname = __dirname2(__filename);`,
      ].join("\n"),
    },
    define: {
      "process.env.NODE_ENV": '"production"',
      "__GP_CLOUD_FIRST_ADMIN_DENIED__": process.argv.includes("--cloud-pilot") ? "true" : "false",
      "__GP_CLOUD_PILOT__": process.argv.includes("--cloud-pilot") ? "true" : "false",
    },
    minify: true,
    external: ["@aws-sdk/client-s3", ...externals, ...alwaysExternal],
    logLevel: "info",
  });
  // An ignored build artifact, signed inside the API payload when assembled.
  // This describes the build only; the compiled guard never reads this file.
  await writeFile(path.join(distDir, "cloud-first-admin-policy.json"), JSON.stringify({
    schema: "gp.cloud-first-admin-policy.v1",
    publicSetupDenied: process.argv.includes("--cloud-pilot"),
    runtimeOverride: false,
    enrollmentImplemented: false,
  }) + "\n");
  await writeFile(path.join(distDir, "cloud-boot-policy.json"), JSON.stringify({
    schema: "gp.cloud-boot-policy.v1",
    cloudPilotBuild: process.argv.includes("--cloud-pilot"),
    automaticStartupTasksAllowed: !process.argv.includes("--cloud-pilot"),
    governedTrainingWorkerAllowed: !process.argv.includes("--cloud-pilot"),
    mutableRuntimeRelayAllowed: !process.argv.includes("--cloud-pilot"),
    runtimeOverride: false,
    allImportEffectsQualified: false,
  }) + "\n");
  await mkdir(path.join(distDir, "data"), { recursive: true });
  for (const name of ["sovereign-package-manifest.json", "sovereign-package-shared-runtime-integrity.json"]) {
    await writeFile(path.join(distDir, "data", name),
      await readFile(path.join(__dirname, "src/data", name)));
  }
  assertRuntimeImportContract(result.metafile!, pkg);
  const piAssetDir = path.join(distDir, "pi-telemetry-kit");
  await mkdir(piAssetDir, { recursive: true });
  await writeFile(path.join(piAssetDir, "pi-fleet-agent.mjs"), piAgent);
  await writeFile(path.join(piAssetDir, "install-pi-fleet-agent.sh"), piInstaller);
  await writeFile(
    path.join(distDir, "edge-hosted-presence.cjs"),
    await readFile(path.join(__dirname, "src/assets/edge-hosted-presence.cjs")),
  );
  await buildPi1Governance(workspaceRoot, path.join(distDir, "pi1-governance"));
  await writeFile(path.join(distDir, "release-content-gate.py"),
    await readFile(path.join(workspaceRoot, "scripts/release-content-gate.py")));
  execFileSync("python3", [path.join(workspaceRoot, "scripts/release-content-gate.py"), distDir],
    { stdio: "inherit" });
  assertApiBuildInputsUnchanged(workspaceRoot, inputDigest);
  await writeFile(path.join(distDir, "build-inputs.sha256"), `${inputDigest}\n`);
  console.log(`recorded API build-input fingerprint ${inputDigest.slice(0, 16)}…`);
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
