#!/usr/bin/env node
/**
 * Legacy Offline Edition release gate.
 *
 * This package is a privileged delivery path. Keep its contract explicit so a
 * local/old dependency install, x64 build, unsigned artifact, or mutable
 * updater source cannot accidentally become a customer release.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { checkJacobSource } from "../check-jacob-release.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageJsonPath = path.join(here, "package.json");
const builderPath = path.join(here, "electron-builder.json");

function major(version) {
  const match = /^\^?(\d+)\.(\d+)\.(\d+)/.exec(version ?? "");
  return match ? match.slice(1).map(Number) : null;
}

function atLeast(version, floor) {
  const actual = major(version);
  const required = major(floor);
  if (!actual || !required) return false;
  return actual[0] > required[0]
    || (actual[0] === required[0] && (actual[1] > required[1]
      || (actual[1] === required[1] && actual[2] >= required[2])));
}

export function releaseGateFailures({
  packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8")),
  builder = JSON.parse(fs.readFileSync(builderPath, "utf8")),
  env = process.env,
  platform = process.platform,
  arch = process.arch,
} = {}) {
  const failures = [];
  if (packageJson.version === "1.1.0") {
    failures.push("Full Jacob v1.1 must use the controlled desktop candidate workflow and reviewed complete runtime; the legacy whole-checkout DMG path is blocked.");
  }
  try { checkJacobSource(); } catch (error) { failures.push(error.message); }
  if (!atLeast(packageJson.devDependencies?.electron, "39.8.10")) {
    failures.push("Electron must be at least 39.8.10.");
  }
  if (!atLeast(packageJson.devDependencies?.["electron-builder"], "26.15.3")) {
    failures.push("electron-builder must be at least 26.15.3.");
  }
  if (packageJson.dependencies?.["electron-updater"]) {
    failures.push("electron-updater must not be present: legacy updates are manual and pinned to the approved release source.");
  }
  const targets = builder.mac?.target ?? [];
  const appleSiliconOnly = targets.every((target) =>
    Array.isArray(target.arch) && target.arch.length === 1 && target.arch[0] === "arm64",
  );
  if (!appleSiliconOnly || targets.length < 2) {
    failures.push("macOS release targets must be explicit dmg + zip Apple Silicon (arm64) only.");
  }
  if (builder.mac?.hardenedRuntime !== true || builder.mac?.notarize === false) {
    failures.push("macOS release must require hardened runtime and must not disable notarization.");
  }
  if (builder.win?.verifyUpdateCodeSignature !== true) {
    failures.push("Windows update signature verification must remain enabled.");
  }
  const publisher = builder.publish?.[0];
  if (publisher?.provider !== "github" || publisher.owner !== "kojie-works" || publisher.repo !== "guardian-posse") {
    failures.push("Updater source must be the approved kojie-works/guardian-posse GitHub release.");
  }
  if (platform !== "darwin" || arch !== "arm64") {
    failures.push("Customer macOS releases may only be built on Apple Silicon macOS.");
  }
  if (!env.APPLE_TEAM_ID || !env.CSC_NAME) {
    failures.push("Apple signing identity and team ID are required for a release build.");
  }
  if (env.SKIP_NOTARIZE === "1" && env.ALLOW_UNVERIFIED_LOCAL_BUILD !== "1") {
    failures.push("SKIP_NOTARIZE=1 requires ALLOW_UNVERIFIED_LOCAL_BUILD=1 and cannot pass the customer release gate.");
  }
  if (env.SKIP_NOTARIZE === "1" && env.GH_TOKEN) {
    failures.push("An unnotarized local QA build may never publish to GitHub Releases.");
  }
  return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const failures = releaseGateFailures();
  if (failures.length) {
    console.error("RELEASE BLOCKED — legacy macOS package is not distributable:");
    for (const failure of failures) console.error(` - ${failure}`);
    process.exit(1);
  }
  console.log("PASS: legacy macOS package release contract is satisfied.");
}