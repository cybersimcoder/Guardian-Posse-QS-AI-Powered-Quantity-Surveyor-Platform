import path from "path";
import { fileURLToPath } from "url";
import { build as esbuild } from "esbuild";
import { rm, readFile } from "fs/promises";
import { generateVerifierAssets } from "./scripts/gen-verifier-assets.js";
import { generateVerifierSignature } from "./scripts/gen-verifier-signature.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// server deps to bundle to reduce openat(2) syscalls
// which helps cold start times without risking some
// packages that are not bundle compatible
const allowlist = [
  "@google/generative-ai",
  "axios",
  "connect-pg-simple",
  "cors",
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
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
  "passport",
  "passport-local",
  "stripe",
  "uuid",
  "ws",
  "zod",
  "zod-validation-error",
];

// Packages that must always be treated as external (resolved at runtime)
// pg is workspace-level and used via dynamic import in dbConnector.ts
const alwaysExternal = ["pg"];

async function buildAll() {
  const distDir = path.resolve(__dirname, "dist");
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

  await esbuild({
    entryPoints: [path.resolve(__dirname, "src/index.ts")],
    platform: "node",
    bundle: true,
    format: "esm",
    outfile: path.resolve(distDir, "index.mjs"),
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
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
