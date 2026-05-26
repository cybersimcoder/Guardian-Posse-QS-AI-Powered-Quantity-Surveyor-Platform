#!/usr/bin/env node
/**
 * Build the three web artifacts in fully-offline mode and stage them
 * under desktop/field-toolkit/resources/web/{guardian,kojie,autospec}/.
 *
 * Each build is run with:
 *   - BASE_PATH set to the path it will be served at in the desktop shell
 *   - VITE_DESKTOP_OFFLINE=true (gate components honor this to bypass
 *     auth/paywall/download flows that require a network)
 *   - NODE_ENV=production
 *
 * Idempotent: wipes the staging dir on each run.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const STAGING = path.resolve(__dirname, "..", "resources", "web");

/** @type {{ slug: string; pkg: string; base: string; dest: string }[]} */
const TARGETS = [
  {
    slug: "guardian-qs",
    pkg: "@workspace/guardian-qs",
    base: "/",
    dest: "guardian",
  },
  {
    slug: "kojie-tools",
    pkg: "@workspace/kojie-tools",
    base: "/kojie-tools/",
    dest: "kojie",
  },
  {
    slug: "autospec",
    pkg: "@workspace/autospec",
    base: "/autospec/",
    dest: "autospec",
  },
];

function run(cmd, args, env) {
  console.log(`\n$ ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    cwd: REPO_ROOT,
    env: { ...process.env, ...env },
  });
  if (r.status !== 0) {
    throw new Error(`command failed (${r.status}): ${cmd} ${args.join(" ")}`);
  }
}

function main() {
  // Fresh staging dir.
  if (existsSync(STAGING)) rmSync(STAGING, { recursive: true, force: true });
  mkdirSync(STAGING, { recursive: true });

  for (const t of TARGETS) {
    console.log(`\n=== Building ${t.slug} for offline (base=${t.base}) ===`);
    run("pnpm", ["--filter", t.pkg, "run", "build"], {
      BASE_PATH: t.base,
      // autospec's vite.config asserts PORT is present even at build time.
      // The value doesn't affect the produced bundle — pick any valid one.
      PORT: "3000",
      VITE_DESKTOP_OFFLINE: "true",
      NODE_ENV: "production",
    });

    // All three web artifacts vite-build into dist/public (not dist/).
    const built = path.join(REPO_ROOT, "artifacts", t.slug, "dist", "public");
    if (!existsSync(built)) {
      throw new Error(`expected build output not found: ${built}`);
    }

    const dest = path.join(STAGING, t.dest);
    mkdirSync(dest, { recursive: true });
    cpSync(built, dest, { recursive: true });
    console.log(`✓ staged ${t.slug} → resources/web/${t.dest}`);
  }

  console.log(`\n✓ All bundles staged at ${STAGING}\n`);
}

main();
