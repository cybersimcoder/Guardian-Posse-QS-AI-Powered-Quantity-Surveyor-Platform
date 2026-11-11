"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { BASELINE, ADAPTER, sha256, transformApp, transformProxy, buildPlan, collect, failure } =
  require("./mac-nucleus-auth-backport-plan.cjs");
const { build, render, MARKER } = require("./render-mac-nucleus-auth-backport-plan.cjs");
const fs = require("node:fs"), path = require("node:path");
const adapter = fs.readFileSync(path.join(__dirname, "../../artifacts/api-server", ADAPTER), "utf8");
// Synthetic source-shape fixtures. They never execute authentication and do not
// stand in for hardware acceptance or require retained Git objects in a shallow clone.
const oldSecurity = ["requireAuth", "requireSuperAdmin", "requirePlatformAuth",
  "requirePlatformSuperAdmin", "verifyPlatformToken"]
  .map(name => `export function ${name}() { throw Error("synthetic fixture"); }`).join("\n");
const oldProxy = 'import { optionalAuth, requireAuth, requireSuperAdmin } from "../middleware/security.js";\n' +
  'router.get("/nucleus/codebooks/status", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {});\n' +
  'router.post("/nucleus/encode", requireAuth, async (req,res)=>{});\n' +
  'router.post("/nucleus/codebooks/:digest/activate", requireAuth, requireSuperAdmin, async (req,res)=>{});\n' +
  'router.post("/nucleus/codebooks/:digest/revoke", requireAuth, requireSuperAdmin, async (req,res)=>{});\n';
const app = 'import { clerkMiddleware } from "@clerk/express";\n' +
  '// retained native repair and frontend routing\n' +
  'app.use((req,res,next)=>{\n  return (clerkMiddleware((req) => ({ a:1 })))(req,res,next);\n});\n' +
  'app.use((req,res,next)=>{\n  return (clerkMiddleware((req) => ({ b:2 })))(req,res,next);\n});\n';

test("native baseline pins only the three explicitly observed source paths", () => {
  assert.deepEqual(Object.keys(BASELINE).sort(),
    ["src/app.ts", "src/middleware/security.ts", "src/routes/nucleus-proxy.ts"].sort());
  for (const digest of Object.values(BASELINE)) assert.match(digest, /^[a-f0-9]{64}$/);
});
test("both Clerk passes get exact-status-only dispatch and unrelated app bytes survive", () => {
  const after = transformApp(app);
  assert.equal((after.match(/handleOfflineNucleusAuth\(req, res, next\)/g)||[]).length, 2);
  assert.equal((after.match(/req.method === "GET"/g)||[]).length, 2);
  assert.ok(after.includes("// retained native repair and frontend routing"));
  assert.equal(after.split('return (clerkMiddleware((req) => ({').length - 1, 2);
  const gate = /^\/(?:api|api-server\/api)\/nucleus\/codebooks\/status$/;
  for (const name of ["/api/nucleus/codebooks/status", "/api-server/api/nucleus/codebooks/status"])
    assert.equal(gate.test(name), true);
  for (const name of ["/api/nucleus/encode", "/api/nucleus/codebooks/x/activate",
    "/api/nucleus/codebooks/status/export", "/api/nucleus/codebooks/status/"])
    assert.equal(gate.test(name), false);
});
test("route backport preserves every lifecycle and codec line", () => {
  const after = transformProxy(oldProxy);
  for (const line of oldProxy.split("\n").filter(line =>
    line.startsWith("router.") && !line.includes('router.get("/nucleus/codebooks/status"')))
    assert.ok(after.includes(line));
  assert.ok(after.includes('router.get("/nucleus/codebooks/status", requireCodebookStatusAccess,'));
  assert.equal(after.replace('\nimport { requireCodebookStatusAccess } from "../middleware/offlineNucleusAuth.js";', "")
    .replace('router.get("/nucleus/codebooks/status", requireCodebookStatusAccess,',
      'router.get("/nucleus/codebooks/status", requireAuth, requireSuperAdmin,'), oldProxy);
});
test("mismatched or ambiguous insertion points stop rather than partially patch", () => {
  for (const input of [app.replace('import { clerkMiddleware }', 'import { changed }'),
    app + app, app.replace('return (clerkMiddleware', 'return (otherMiddleware'),
    app + '\n// handleOfflineNucleusAuth'])
    assert.throws(() => transformApp(input), /APP_INSERTION_POINTS/);
  assert.throws(() => transformProxy(oldProxy + oldProxy), /STATUS_ROUTE_INSERTION/);
  assert.throws(() => transformProxy(transformProxy(oldProxy)), /STATUS_ROUTE_INSERTION/);
});
test("source plan fingerprints proposed bytes and never returns security as a replacement", () => {
  const inputs = {"src/app.ts":app, "src/middleware/security.ts":oldSecurity,
    "src/routes/nucleus-proxy.ts":oldProxy};
  const expected = Object.fromEntries(Object.entries(inputs).map(([name, text]) => [name, sha256(text)]));
  const plan = buildPlan(inputs, adapter, expected);
  assert.equal(plan.files.length, 3);
  assert.equal(plan.proposed["src/middleware/security.ts"], undefined);
  assert.equal(plan.files.find(f => f.file === ADAPTER).beforeSha256, null);
  for (const entry of plan.files) assert.equal(entry.proposedSha256, sha256(plan.proposed[entry.file]));
  assert.throws(() => buildPlan(inputs, adapter), /SOURCE_PREIMAGE_MISMATCH/);
  assert.throws(() => buildPlan(inputs, "unavailable", expected), /REVIEWED_ADAPTER_UNAVAILABLE/);
});
test("wrong host stops and errors never disclose private message text", () => {
  if (process.platform !== "darwin")
    assert.throws(() => collect({adapterText:adapter}), /NATIVE_MAC_NODE22_OWNER_REQUIRED/);
  const result = failure(Error("private path or secret"));
  assert.equal(result.reason, "BACKPORT_SOURCE_PLAN_UNAVAILABLE");
  assert.equal(result.sourceFilesWritten, false);
  assert.equal(result.httpRequests, false);
  assert.equal(result.productionReady, false);
  assert.equal(JSON.stringify(result).includes("private path or secret"), false);
});
test("self-contained handoff parses and declares no apply or recovery completion", () => {
  const {command} = build();
  new Function(command.slice(command.indexOf("\n")+1, command.lastIndexOf(MARKER)));
  const html = render();
  for (const disclosure of ["READ-ONLY SOURCE PLAN", "not a repair", "security.ts untouched",
    "does not repair other offline workflows", "No cloud secrets are requested",
    "SOURCE_BACKPORT_PLAN_AVAILABLE_NOT_APPLIED"])
    assert.ok(html.includes(disclosure));
  assert.equal(html.includes("source contents"), true);
});
