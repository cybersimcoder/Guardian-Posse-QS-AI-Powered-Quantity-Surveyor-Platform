import path from "path";
import { fileURLToPath } from "url";
import { build as esbuild } from "esbuild";
import { rm, readFile, writeFile, mkdir } from "fs/promises";
import { createHash } from "crypto";
import { generateVerifierAssets } from "./scripts/gen-verifier-assets.js";
import { generateVerifierSignature } from "./scripts/gen-verifier-signature.js";
import { computeApiBuildInputDigest } from "./scripts/api-build-input-digest.js";
import { createEnrollmentKit } from "./src/routes/pi-enrollment-kit-assets.js";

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
  "http-proxy-middleware",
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
const alwaysExternal = [];

async function buildAll() {
  const distDir = path.resolve(__dirname, "dist");
  const workspaceRoot = path.resolve(__dirname, "../..");
  await rm(distDir, { recursive: true, force: true });

  // The Defense Case brochure is served only by its authenticated API route.
  // Stage the exact attached bytes beside the production bundle; never publish
  // it under a web application's static-assets directory.
  const defenseCasePdfPath = path.join(
    workspaceRoot,
    "attached_assets",
    "HF_Incident_Handout_v2_1790617692994.pdf",
  );
  const defenseCasePdf = await readFile(defenseCasePdfPath);
  const defenseCasePdfSha256 = createHash("sha256").update(defenseCasePdf).digest("hex");
  const expectedDefenseCasePdfSha256 = "e0224e23841b445ee35393850ce9d438b83c2b50940ed8e430269b274efca51b";
  if (defenseCasePdfSha256 !== expectedDefenseCasePdfSha256) {
    throw new Error(`Defense Case handout missing or changed: expected SHA-256 ${expectedDefenseCasePdfSha256}, got ${defenseCasePdfSha256}`);
  }
  const defenseCaseAssetDir = path.join(distDir, "defense-case");
  await mkdir(defenseCaseAssetDir, { recursive: true });
  await writeFile(path.join(defenseCaseAssetDir, "handout.pdf"), defenseCasePdf);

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
  await esbuild({
    entryPoints: {
      index: path.resolve(__dirname, "src/index.ts"),
      aiEscapeSimulationWorker: path.resolve(__dirname, "src/services/aiEscapeSimulationWorker.ts"),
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
    },
    minify: true,
    external: [...externals, ...alwaysExternal],
    logLevel: "info",
  });
  const piAssetDir = path.join(distDir, "pi-telemetry-kit");
  await mkdir(piAssetDir, { recursive: true });
  await writeFile(path.join(piAssetDir, "pi-fleet-agent.mjs"), piAgent);
  await writeFile(path.join(piAssetDir, "install-pi-fleet-agent.sh"), piInstaller);
  const inputDigest = computeApiBuildInputDigest(workspaceRoot);
  await writeFile(path.join(distDir, "build-inputs.sha256"), `${inputDigest}\n`);
  console.log(`recorded API build-input fingerprint ${inputDigest.slice(0, 16)}…`);
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
