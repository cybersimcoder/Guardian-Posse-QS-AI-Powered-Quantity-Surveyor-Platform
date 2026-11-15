#!/usr/bin/env node
// Reverify the retained signed payload; inspect its authorization syntax as data.
// Never import application modules or accept credentials.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const manifest = "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c";
const appDigest = "9cc872520d82d8501a645c72cc00a38e94e568aacc61488c7b224825e282744b";
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const expectedRoutes = [
  ["GET", "/platform/setup-status", 1],
  ["POST", "/platform/setup", 1],
  ["POST", "/platform/login", 1],
  ["POST", "/platform/accept-invite", 1],
  ["GET", "/platform/me", 2],
  ["POST", "/platform/change-password", 2],
  ["GET", "/platform/users", 3],
  ["POST", "/platform/invite", 3],
  ["PATCH", "/platform/users/:id", 3],
  ["DELETE", "/platform/invites/:id", 3],
];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: null, timeout: 120000, maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
  if (result.error || result.status !== 0) {
    throw new Error("Static review command failed: " + (result.error?.message ?? result.stderr.toString().slice(-1500)));
  }
  return result.stdout;
}

export function assess(inventory, app) {
  if (inventory.publisherSignatureVerified !== true || inventory.manifestSha256 !== manifest ||
      inventory.releaseCodeExecuted !== false || inventory.applicationStarted !== false ||
      inventory.databaseChanged !== false || digest(app) !== appDigest) {
    throw new Error("Unexpected or unverified signed review input");
  }
  const signed = inventory.files.find(file => file.file === "dist/chunk-RQL3OHEU.mjs");
  if (!signed || signed.sha256 !== appDigest) throw new Error("Signed application inventory differs");
  const routes = expectedRoutes.map(([method, route, count]) => {
    const candidates = signed.routeDeclarations.filter(item => item.method === method && item.path === route);
    if (candidates.length !== 1 || candidates[0].handlerArguments !== count) {
      throw new Error("Platform route shape differs: " + method + " " + route);
    }
    return { method, path: route, handlerArguments: count,
      sourceOffsetUtf16: candidates[0].startUtf16,
      classification: count === 1 ? "NO_ROUTE_MIDDLEWARE_OBSERVED" :
        count === 2 ? "ONE_ROUTE_MIDDLEWARE_OBSERVED" : "TWO_ROUTE_MIDDLEWARE_OBSERVED" };
  });
  const text = app.toString("utf8");
  const start = text.indexOf('Al.post("/platform/setup"');
  const end = text.indexOf('Al.post("/platform/login"', start + 1);
  if (start < 0 || end <= start || start !== routes[1].sourceOffsetUtf16) {
    throw new Error("First-admin route could not be independently located");
  }
  const setup = text.slice(start, end);
  if (!setup.includes("pg_advisory_xact_lock") ||
      !setup.includes('role:"superAdmin"') ||
      !setup.includes("setup_already_complete") ||
      !text.includes("setup-status|setup|login|accept-invite") ||
      text.split('||tze.test(t.originalUrl.split("?")[0])||rze.test(').length !== 3 ||
      !text.includes('function bl(){return process.env.GP_AUTH_MODE?.trim()==="local"}') ||
      !text.includes('function AG(t,e,r){return bl()?(r(),!0):!1}')) {
    throw new Error("First-admin or identity-mode source shape differs");
  }
  return {
    status: "FIRST_ADMIN_AND_AUTH_COVERAGE_NOT_QUALIFIED",
    manifestSha256: manifest, applicationChunkSha256: appDigest,
    reportKind: "AUTHENTICATED_STATIC_SYNTAX_ONLY",
    routes,
    observations: {
      publicSetupBypassListed: true,
      publicSetupBypassIndependentOfLocalMode: true,
      setupHasNoRouteMiddleware: true,
      firstAdminRoleInHandler: "superAdmin",
      concurrencyLockPresent: true,
      ownerAuthorizationEstablished: false,
      localModeClerkDecorationSkipped: true,
      signedApplicationMentionsClerkSecretKey: signed.environmentReads.some(item => item.name === "CLERK_SECRET_KEY"),
      otherRoutesAuthorizationQualified: false,
      signedFrontendCoverageQualified: false,
      liveSignInQualified: false,
    },
    requiresBeforeActivation: [
      "Owner-authorized, installation-scoped first-admin admission before any reachable empty user table.",
      "Explicit identity-mode decision and per-product server-side owner/role denial matrix.",
      "Representative browser-to-API and machine-route negative/positive tests in a separately admitted synthetic setting.",
      "No workspace secret transfer, unrelated database mutation or relaxation of outbound isolation.",
    ],
    signedCodeExecuted: false, applicationStarted: false,
    accountCreated: false, schemaChanged: false, activationBlocked: true,
  };
}

function main() {
  if (process.argv.length !== 4) {
    throw new Error("Usage: assess-pilot-first-admin.mjs SIGNED_RELEASE IGNORED_OUTPUT_JSON");
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const release = path.resolve(process.argv[2]);
  const output = path.resolve(process.argv[3]);
  if (!output.startsWith(path.join(root, "generated-artifacts") + path.sep) || fs.existsSync(output)) {
    throw new Error("Output must be a new file inside ignored generated-artifacts");
  }
  const temp = fs.mkdtempSync(path.join(root, "generated-artifacts/pilot-auth-check-"));
  try {
    const inventoryPath = path.join(temp, "inventory.json");
    run("node", [path.join(root, "scripts/cloud/review-pilot-readiness.mjs"), release, inventoryPath], { cwd: root });
    const inventory = JSON.parse(fs.readFileSync(inventoryPath, "utf8"));
    const payload = path.join(release, "payloads/api-server.tar.gz");
    if (digest(fs.readFileSync(payload)) !== inventory.payloadSha256) {
      throw new Error("Signed API payload changed after verification");
    }
    const app = run("tar", ["-xOf", payload, "./dist/chunk-RQL3OHEU.mjs"], { cwd: root });
    if (digest(fs.readFileSync(payload)) !== inventory.payloadSha256) {
      throw new Error("Signed API payload changed during static read");
    }
    const report = assess(inventory, app);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    console.log(JSON.stringify({
      status: report.status, publicSetupBypassListed: true,
      ownerAuthorizationEstablished: false, routeShapesObserved: report.routes.length,
      signedCodeExecuted: false, applicationStarted: false, output,
    }, null, 2));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
