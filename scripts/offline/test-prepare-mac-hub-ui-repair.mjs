import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { prepare, repairApp, repairNav, repairDashboard, BASE } from "./prepare-mac-hub-ui-repair.mjs";

test("repair preserves the old baseline and changes only the frontend", () => {
  const p = prepare();
  assert.equal(p.files.length, 18);
  assert.equal(p.productionReady, false);
  assert.equal(p.backendUpdate, false);
  assert.equal(p.serviceRestart, false);
  assert.ok(p.files.every(r => r.file.startsWith("artifacts/guardian-qs/src/") || r.file.startsWith("lib/api-client-react/src/")));
  const sharedIndex = p.files.find(r => r.file === "lib/api-client-react/src/index.ts");
  assert.match(Buffer.from(sharedIndex.content, "base64").toString(), /export \* from "\.\/local-account-recovery"/);
  assert.ok(p.files.some(r => r.file === "lib/api-client-react/src/local-account-recovery.ts"));
  const dashboard = Buffer.from(p.files.find(r => r.file.endsWith("/pages/dashboard.tsx")).content, "base64").toString();
  assert.match(dashboard, /canSeeCommandMenu\(auth, auth\.authSource === "platform"\)/);
  assert.doesNotMatch(dashboard, /isAdminEmail/);
  assert.throws(() => repairDashboard(dashboard));
  assert.ok(p.preserved.some(r => r.file === "scripts/offline/start.sh"));
  const app = Buffer.from(p.files.find(r => r.file.endsWith("/App.tsx")).content, "base64").toString();
  assert.match(app, /hub-governance.*HubGovernanceCompatibility/);
  assert.match(app, /local-account.*LocalHubAccess/);
  assert.match(app, /const isOfflineMode = hubAuth.local/);
  const nav = Buffer.from(p.files.find(r => r.file.endsWith("/GlobalNav.tsx")).content, "base64").toString();
  assert.match(nav, /canSeeCommandMenu\(auth, hubAuth.local\)/);
  assert.match(nav, /native-local-account/);
  assert.match(nav, /path: "\/hub-governance"/);
  const mode = Buffer.from(p.files.find(r => r.file.endsWith("/hub-auth-mode.ts")).content, "base64").toString();
  assert.match(mode, /resolveHubAuth\("local"/);
});
test("route and navigation anchors refuse reapplication or a mismatched baseline", () => {
  const read = p => execFileSync("git", ["show", `${BASE}:artifacts/guardian-qs/src/${p}`]).toString();
  assert.throws(() => repairApp(repairApp(read("App.tsx"))), /Ambiguous/);
  assert.throws(() => repairNav(repairNav(read("components/layout/GlobalNav.tsx"))), /Ambiguous/);
  assert.throws(() => repairApp("unrelated source"), /Ambiguous/);
});
