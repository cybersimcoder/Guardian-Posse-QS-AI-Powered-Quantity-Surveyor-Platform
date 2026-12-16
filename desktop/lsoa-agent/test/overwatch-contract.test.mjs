import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const main = fs.readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
const preload = fs.readFileSync(new URL("../src-main/preload.ts", import.meta.url), "utf8");
const overwatch = fs.readFileSync(new URL("../src-main/overwatch.ts", import.meta.url), "utf8");
const renderer = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const app = fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");
const packageJson = fs.readFileSync(new URL("../package.json", import.meta.url), "utf8");

test("Overwatch IPC exposes only fixed local read-only actions and preserves Electron isolation", () => {
  for (const handler of [
    "agent:overwatch:catalog",
    "agent:overwatch:skill",
    "agent:overwatch:scan",
    "agent:overwatch:watch:status",
    "agent:overwatch:watch:set",
    "agent:overwatch:peer-refresh",
  ]) {
    assert.match(main, new RegExp(`ipc\\.handle\\("${handler.replaceAll(":", "\\:")}"`));
  }
  assert.match(main, /skillId !== "host\.processes" && skillId !== "host\.listeners" && skillId !== "host\.security-posture"/);
  assert.match(preload, /"host\.processes" \| "host\.listeners" \| "host\.security-posture"/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(renderer, /script-src 'self'/);
  // The Hub setup notification is fixed and strips the Electron event object;
  // no generic listener or additional channel is exposed to the renderer.
  assert.match(preload, /ipcRenderer\.on\("agent:hub:setup-requested", listener\)/);
  assert.doesNotMatch(
    preload.replace('ipcRenderer.on("agent:hub:setup-requested", listener)', ""),
    /ipcRenderer\.(send|on|once)\(/,
  );
});

test("peer catalog refresh is explicit, config-bound, bounded, and never a startup probe", () => {
  const peerStart = main.indexOf('ipc.handle("agent:overwatch:peer-refresh"');
  assert.ok(peerStart >= 0, "Governed peer handler must exist.");
  const peerHandler = main.slice(peerStart);
  assert.match(peerHandler, /payload !== undefined/);
  assert.match(peerHandler, /if \(!config\.hubEnabled\)/);
  assert.match(peerHandler, /isAllowedHubUrl\(hubApiBase\)/);
  assert.match(peerHandler, /fetchPeerCatalog\(/);
  assert.match(overwatch, /redirect: "error"/);
  assert.match(overwatch, /PEER_CATALOG_TIMEOUT_MS = 8_000/);
  assert.match(overwatch, /PEER_CATALOG_RESPONSE_LIMIT_BYTES = 256 \* 1024/);
  assert.match(overwatch, /spiderclaw\/native\/overwatch\/catalog/);
  assert.match(overwatch, /verifyCatalogIntegrity\(catalog\)/);
  assert.match(overwatch, /checksumCatalog\(catalog\)/);
  assert.match(main, /const hubConfigGeneration = createGenerationCounter\(\)/);
  assert.equal((main.match(/hubConfigGeneration\.advance\(\)/g) || []).length, 2);
  assert.match(peerHandler, /const capturedHubConfigGeneration = hubConfigGeneration\.snapshot\(\)/);
  assert.match(peerHandler, /!hubConfigGeneration\.isCurrent\(capturedHubConfigGeneration\)/);
  assert.match(overwatch, /require\("\.\/cyber-overwatch\.cjs"\)/);
  assert.doesNotMatch(overwatch, /require\("@workspace\/cyber-overwatch"\)/);
  assert.match(packageJson, /node scripts\/stage-overwatch\.mjs/);
  assert.match(app, /OVERWATCH_DISPLAY_STALE_AFTER_MS = 65_000/);
  assert.doesNotMatch(main.slice(main.indexOf("app.whenReady()")), /overwatch\.(scanLocal|startWatch|comparePeerCatalog)/);
  assert.match(app, /overwatch-peer-refresh/);
});

test("watch is explicit, nonpersistent, and cannot grant containment or feed chat automatically", () => {
  assert.match(overwatch, /WATCH_INTERVAL_MS = 30_000/);
  assert.match(overwatch, /if \(!enabled \|\| generation !== watchGeneration \|\| inFlight \|\| scanInProgress\) return/);
  assert.match(overwatch, /baselineGeneration/);
  assert.match(overwatch, /latestRunStatus: WatchStatus\["status"\]/);
  assert.match(main, /overwatch\.stopWatch\(\)/);
  assert.match(renderer, /Enable 30-second local watch/);
  assert.match(app, /First sample is baseline only/);
  assert.doesNotMatch(overwatch, /createReceipt|writeConfigValue|ipcMain|listen\(/);
});