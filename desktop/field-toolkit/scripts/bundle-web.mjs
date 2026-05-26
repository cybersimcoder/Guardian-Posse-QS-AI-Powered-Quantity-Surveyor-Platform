#!/usr/bin/env node
/**
 * bundle-web.mjs — build all three web artifacts with the offline flag
 * enabled and stage them under `resources/web/{guardian,kojie,autospec}/`
 * so the Electron main process can serve them from a local Express mount.
 *
 * Why a script and not a one-liner: each artifact has its own vite config
 * with its own BASE_URL convention, so we have to do per-artifact env
 * overrides and per-artifact copy. Keeping this in one file means
 * `pnpm run bundle:web` does exactly the right thing in CI without
 * needing yaml indentation gymnastics.
 *
 * Idempotent: nukes the per-slug staging dir before copying so re-runs
 * don't accumulate stale chunks from a previous build.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, cpSync, statSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const STAGE_ROOT = path.resolve(__dirname, "..", "resources", "web");

const ARTIFACTS = [
  { slug: "guardian", pkg: "@workspace/guardian-qs", dir: "artifacts/guardian-qs", basePath: "/guardian/" },
  { slug: "kojie",    pkg: "@workspace/kojie-tools", dir: "artifacts/kojie-tools", basePath: "/kojie/" },
  { slug: "autospec", pkg: "@workspace/autospec",    dir: "artifacts/autospec",    basePath: "/autospec/" },
];

function log(msg) {
  process.stdout.write(`[bundle-web] ${msg}\n`);
}
function die(msg) {
  process.stderr.write(`[bundle-web] FATAL: ${msg}\n`);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  log(`$ ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    cwd: REPO_ROOT,
    env: { ...process.env, ...(opts.env ?? {}) },
    shell: false,
  });
  if (r.status !== 0) die(`command failed with exit ${r.status}: ${cmd} ${args.join(" ")}`);
}

function copyDist(from, to) {
  if (!existsSync(from)) die(`expected build output missing: ${from}`);
  if (existsSync(to)) rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  // cpSync with recursive copies the contents of `from` into `to`.
  cpSync(from, to, { recursive: true });
  // Verify there's an index.html at the destination root — if BASE_PATH
  // was wrong we'd end up with a nested folder.
  if (!existsSync(path.join(to, "index.html"))) {
    die(`no index.html at ${to} after copy (BASE_PATH misconfigured?)`);
  }
  let bytes = 0, files = 0;
  function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else { bytes += statSync(p).size; files++; }
    }
  }
  walk(to);
  log(`  → staged ${files} files (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
}

log(`repo: ${REPO_ROOT}`);
log(`stage: ${STAGE_ROOT}`);
mkdirSync(STAGE_ROOT, { recursive: true });

for (const a of ARTIFACTS) {
  log(`──── building ${a.pkg} (BASE_PATH=${a.basePath}) ────`);
  run("pnpm", ["--filter", a.pkg, "run", "build"], {
    env: {
      VITE_DESKTOP_OFFLINE: "true",
      BASE_PATH: a.basePath,
      NODE_ENV: "production",
      // Some vite configs in this monorepo (autospec) require PORT even
      // for a build. It's only used to bind the dev server, not the
      // output, so any free-looking value is fine.
      PORT: "65535",
    },
  });
  // Each vite config in the monorepo outputs to <artifact>/dist/public.
  const from = path.join(REPO_ROOT, a.dir, "dist", "public");
  const to = path.join(STAGE_ROOT, a.slug);
  copyDist(from, to);
}

log("done — bundles ready under resources/web/");
