"use strict";
// Review-only source assembly. Never invokes a native installer or live service.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const info = JSON.parse(fs.readFileSync("/tmp/mac-hub-isolated-stage.json", "utf8"));
const candidates = JSON.parse(fs.readFileSync("/tmp/mac-hub-review-candidate-diff.json", "utf8"));
const selected = candidates.filter(({ path: p }) =>
  (p.startsWith("scripts/offline/") && !/install-lsoa|validate-lsoa|test-install-lsoa|hcc-poll/.test(p)) ||
  /^artifacts\/api-server\/src\/(?:services\/localLanDiscovery|routes\/(?:lna|pi-telemetry|edge-hosted-presence-assets|mac-hub-readiness|mac-hub-mission-ops|mac-hub-receipt-signing)|assets\/edge-hosted-presence|lib\/(?:offlineFleetBrowserAccess|offlineReadinessProbe|macHubReceiptSigning)|app\.platform-pi-auth)/.test(p) ||
  /^artifacts\/guardian-qs\/src\/(?:components\/(?:Local|EdgePresencePanel|HostedEdgeCompanionSetup|__tests__\/(?:Local|HostedEdgeCompanionSetup))|lib\/(?:localHubSession|localSignedFleet|authContext|api\.ts|__tests__\/local)|pages\/(?:LanNetworkAnalyst|PiTelemetry|FleetLiveDashboard|__tests__\/(?:LanNetworkAnalyst|PiTelemetry|FleetLiveDashboard)))/.test(p) ||
  /^artifacts\/sovereign-wl-composer\/src\/lib\/(?:pi-fleet-identity|signed-fleet-presentation)/.test(p)
);
for (const entry of selected) {
  const target = path.join(info.destination, entry.path);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(info.source, entry.path), target);
  fs.chmodSync(target, fs.statSync(path.join(info.source, entry.path)).mode & 0o777);
}
const corrections = [
  "artifacts/api-server/src/routes/recruiting-scout-priorities.ts",
  "artifacts/api-server/src/routes/white-label-installation-receipts.ts",
  "artifacts/api-server/src/services/scoutPriorities.ts",
];
const correctionRoot = path.join(info.source, ".agents/outputs/mac-hub-update/corrected-source");
const presentCorrections = corrections.filter(p => fs.existsSync(path.join(correctionRoot, p)));
if (presentCorrections.length && presentCorrections.length !== corrections.length)
  throw new Error("Incomplete reviewed typecheck corrections");
for (const p of presentCorrections) {
  fs.copyFileSync(path.join(correctionRoot, p), path.join(info.destination, p));
}
const shared = [];
const replaceOnce = (text, old, replacement) => {
  if (text.split(old).length !== 2) throw new Error("Ambiguous shared-file curation");
  return text.replace(old, replacement);
};
// Keep unrelated rate-limit, CORS, CRM, recruiting and Overwatch changes out.
const appPath = "artifacts/api-server/src/app.ts";
const currentApp = fs.readFileSync(path.join(info.source, appPath), "utf8");
let app = fs.readFileSync(path.join("/tmp/mac-base-shared", appPath), "utf8");
app = replaceOnce(app, 'import { isOfflineReadinessProbe } from "./lib/offlineReadinessProbe.js";',
  'import { isOfflineReadinessProbe } from "./lib/offlineReadinessProbe.js";\nimport { isOfflineFleetBrowserReadPath } from "./lib/offlineFleetBrowserAccess.js";');
app = replaceOnce(app, "requireApiKey, verifyPlatformToken", "requireApiKey, verifyPlatformToken, verifyToken");
const operatorLine = currentApp.match(/^const PI_OPERATOR_ADMIN_RE = .*;$/m)?.[0];
if (!operatorLine) throw new Error("Missing operator-route definition");
app = app.replace(/^const PI_OPERATOR_ADMIN_RE = .*;$/m, operatorLine);
const start = currentApp.indexOf("const PI_EXCHANGE_OWNER_BROWSER_RE");
const end = currentApp.indexOf("\napp.use(", start);
if (start < 0 || end < start) throw new Error("Missing verified owner helper");
const insertAt = app.indexOf("\napp.use(", app.indexOf("function isPlatformPiOperatorRequest"));
if (insertAt < 0) throw new Error("Missing Clerk boundary");
app = app.slice(0, insertAt) + "\n" + currentApp.slice(start, end) + "\n" + app.slice(insertAt);
app = app.replaceAll("if (isPlatformPiOperatorRequest(req)) return next();",
  'if (isPlatformPiOperatorRequest(req) || isVerifiedExchangePiOwnerRequest(req)) return next();\n  if (!process.env.CLERK_SECRET_KEY && PI_EXCHANGE_OWNER_BROWSER_RE.test(req.originalUrl.split("?")[0])) {\n    return res.status(401).json({ error: "local_hub_sign_in_required" });\n  }');
const firstGate = app.indexOf('  // Edge enrollment and beacons authenticate inside pi-telemetry.ts');
if (firstGate < 0) throw new Error("Missing offline fleet gate location");
app = app.slice(0, firstGate) +
  '  if (!process.env.CLERK_SECRET_KEY && isOfflineFleetBrowserReadPath(req.method, req.originalUrl)) {\n    return res.status(401).json({ error: "local_hub_sign_in_required" });\n  }\n' + app.slice(firstGate);
fs.writeFileSync(path.join(info.destination, appPath), app);
shared.push(appPath);
const indexPath = "artifacts/api-server/src/routes/index.ts";
let index = fs.readFileSync(path.join("/tmp/mac-base-shared", indexPath), "utf8");
index = replaceOnce(index, "router.use(piTelemetryRouter);", "");
index = replaceOnce(index, "router.use(auditMiddleware);",
  "router.use(auditMiddleware);\n\n// Reach telemetry's endpoint-specific owner/operator/ticket/signature guards\n// before unrelated root-mounted catch-all middleware.\nrouter.use(piTelemetryRouter);");
fs.writeFileSync(path.join(info.destination, indexPath), index);
shared.push(indexPath);
const files = [...new Set([...selected.map(e => e.path), ...presentCorrections, ...shared])].sort().map(p => {
  const bytes = fs.readFileSync(path.join(info.destination, p));
  return {
    path: p, mode: fs.statSync(path.join(info.destination, p)).mode & 0o111 ? "100755" : "100644",
    blob: crypto.createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex"),
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length,
    curatedSharedFile: shared.includes(p)
  };
});
fs.writeFileSync("/tmp/mac-hub-review-overlay.json", JSON.stringify(files, null, 2));
console.log(JSON.stringify({ destination: info.destination, changedFiles: files.length, changedBytes: files.reduce((n, e) => n + e.bytes, 0), curatedSharedFiles: shared }, null, 2));