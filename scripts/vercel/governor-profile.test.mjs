import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configurationForProfile, MULTI_APP_PROFILE } from "./deployment-profile.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const base = "artifacts/api-server/src/";
test("entrypoint has no runtime static application imports or listener", () => {
  const source = read(`${base}hosted/vercel.ts`);
  const imports = source.match(/^import .*$/gm) ?? [];
  assert.ok(imports.every(line => line.startsWith("import type ") ||
    line === 'import { canonicalHostedOrigins } from "./origin-policy.js";'));
  assert.doesNotMatch(source, /\.listen\s*\(|createServer\s*\(|runStartupTasks/);
  assert.match(source, /hosted_governor_disabled/);
});
test("shared origin policy cannot import the entrypoint or any application dependency", () => {
  const policy = read(`${base}hosted/origin-policy.ts`);
  assert.doesNotMatch(policy, /\bimport\b|\brequire\s*\(/);
  const app = read(`${base}hosted/governor-app.ts`);
  assert.match(app, /import type \{ HostedGovernorConfiguration \} from "\.\/vercel\.js"/);
  assert.match(app, /import \{ canonicalHostedOrigins \} from "\.\/origin-policy\.js"/);
});
test("production composition uses only the four audited dependency roots", () => {
  const source = read(`${base}hosted/governor-app.ts`);
  const dynamic = [...source.matchAll(/import\("([^"]+)"\)/g)].map(match => match[1]);
  assert.deepEqual(dynamic.sort(), [
    "../lib/hostedClerkMiddleware.js", "../middleware/security.js",
    "../routes/clerk-exchange.js", "../routes/guardian-governor.js",
  ].sort());
  assert.doesNotMatch(source, /(?:from|import\()\s*["'].*(?:\/app|\/index|\/auth)\.js/);
  assert.doesNotMatch(source, /\b(?:setInterval|setTimeout|spawn|execFile|mkdirSync|writeFileSync)\s*\(/);
  assert.match(source, /trust proxy", false/);
});
test("hosted decoration uses a narrow offline-aware factory without session SDK reads", () => {
  const factory = read(`${base}lib/hostedClerkMiddleware.ts`);
  assert.deepEqual(factory.match(/^import .*$/gm), [
    'import { clerkMiddleware } from "@clerk/express";',
    'import { isOfflineIdentityMode } from "./offlineIdentityMode.js";',
  ]);
  assert.doesNotMatch(factory, /\bgetAuth\b|import\s*\(|\brequire\s*\(/);
  assert.match(factory, /if \(isOfflineIdentityMode\(\)\) throw new Error\("hosted_governor_offline_identity_mode"\)/);
  assert.match(factory, /return clerkMiddleware\(\{ authorizedParties: \[\.\.\.origins\] \}\)/);
  assert.ok(factory.indexOf("if (isOfflineIdentityMode())") < factory.indexOf("return clerkMiddleware("));
  const app = read(`${base}hosted/governor-app.ts`);
  assert.match(app, /decorate: clerk\.createHostedClerkMiddleware\(configuration\.origins\)/);
});
test("legacy exchange registration shares the extracted handler", () => {
  const legacy = read(`${base}routes/auth.ts`);
  assert.match(legacy, /router\.post\('\/auth\/clerk-exchange', clerkExchange\)/);
  assert.doesNotMatch(legacy, /clerkClient\.users\.getUser/);
  const exchange = read(`${base}routes/clerk-exchange.ts`);
  assert.match(exchange, /getAuth\(req\)\.userId/);
  assert.match(exchange, /generateClerkExchangeToken\(email, isAdmin, clerkUserId\)/);
  assert.doesNotMatch(exchange, /req\.body|req\.headers|from ["']\.\/auth/);
});
test("configuration does not activate the API service or add bindings", () => {
  const vercel = configurationForProfile(MULTI_APP_PROFILE, root);
  for (const key of ["services", "functions", "bindings", "rewrites"]) {
    assert.equal(Object.hasOwn(vercel, key), false);
  }
  assert.equal(vercel.framework, null);
  assert.equal(vercel.outputDirectory, "dist/vercel-static/public");
  assert.equal(vercel.buildCommand, "node scripts/vercel/build-static-site.mjs --build");
  assert.equal(vercel.routes[0].status, 503);
  for (const pathname of ["/api", "/api/jobs", "/api-server/jobs",
    "/guardian-crm/api/jobs", "/guardianposse-grid/api-server/jobs"]) {
    assert.ok(new RegExp(vercel.routes[0].src).test(pathname));
  }
  assert.ok(vercel.routes.every(route => !Object.hasOwn(route, "middlewarePath") &&
    (!route.dest || route.dest.startsWith("/") && !route.dest.startsWith("//"))));
  assert.equal(read("scripts/vercel/service-map.json").includes("BLOCKED_PENDING_REQUEST_GRAPH_QUALIFICATION"), true);
});
test("hosted entry verifies the packaged artifact before importing the application", () => {
  const entry = read(`${base}hosted/vercel.ts`);
  assert.ok(entry.indexOf("loadCodecArtifactBinding(import.meta.url") < entry.indexOf('import("./governor-app.js")'));
  assert.match(entry, /GP_HOSTED_GOVERNOR_ARTIFACT_DIGEST/);
  assert.match(entry, /EPHEMERAL_DATABASE_TESTS/);
  const app = read(`${base}hosted/governor-app.ts`);
  assert.match(app, /createGuardianGovernorRouter\(binding\)/);
});
test("hosted router selects strict transaction evidence and passes a binding to the unchanged adapter allowlist", () => {
  const route = read(`${base}routes/guardian-governor.ts`);
  assert.match(route, /hosted \? appendHostedGovernorReceipt/);
  assert.match(route, /if \(hosted\) return null/);
  assert.match(route, /safeAdapter\(locked.toolId, locked.action, parsed.data.payload, hosted\)/);
  assert.match(route, /expectedReceipt\(locked, "approval.create", \(approval as any\)\.receiptId\)/);
  // Current approver checks may revoke an approval, never bypass hosted proof.
  assert.match(route, /const selection = "approverEmail" in parsed\.data \? parsed\.data\.approverEmail : undefined/);
  assert.match(route, /if \(!canApproveAs\(req, selection\)\)/);
  assert.match(route, /router\.post\("\/approvals", \(req, res\) => recordHumanDecision\(req, res, false\)\)/);
  assert.match(route, /router\.post\("\/decisions", \(req, res\) => recordHumanDecision\(req, res, true\)\)/);
  const requested = route.indexOf('const requested = hosted ? await verifyHostedGovernorReceipt');
  const denial = route.indexOf('if (decision === "deny")');
  assert.ok(requested >= 0 && denial > requested, "hosted request proof must be verified before a denial is committed");
  assert.match(route, /if \(!receipt \|\| !isSuperAdminEmail\(receipt\.actor\)\) return rejectLifecycle/);
  assert.match(route, /if \(!approvalReceipt \|\| !isSuperAdminEmail\(approvalReceipt\.actor\)\)/);
  assert.doesNotMatch(route, /if\s*\(\s*isSuperAdminEmail|isSuperAdminEmail\([^)]*\)\s*\|\|/);
  const core = read(`${base}lib/nucleus-probe-core.ts`);
  assert.doesNotMatch(core, /from .*governedNucleusRuntime|readFileSync|existsSync/);
});
test("strict writer never creates schema, uses a global transaction or falls back to a best-effort projection", () => {
  const writer = read(`${base}lib/hosted-governor-evidence.ts`)
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(writer, /\bpool\.|db\.transaction|appendGovernanceAction\(|appendChainedAudit\(|CREATE\s+(?:UNIQUE\s+)?INDEX/i);
  assert.match(writer, /FROM pg_index/);
  assert.match(writer, /crypto\.verify/);
  assert.match(writer, /crypto\.sign/);
  assert.match(writer, /AUDIT_REQUIRE_PQC/);
  assert.match(writer, /verifyProjection\(tx, receipt/);
});
