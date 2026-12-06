// Mac App Store client: guardrail and connection tests (pure Node, no Electron).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { masSourceFailures, masSigningFailures, parseEntitlements } from "./mas-gate.mjs";

const require = createRequire(import.meta.url);
const connection = require("./mas-client/connection.cjs");
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => fs.readFileSync(path.join(here, file), "utf8");
const builder = JSON.parse(read("electron-builder.mas.json"));
const legacyBuilder = JSON.parse(read("electron-builder.json"));
const entitlements = read("assets/entitlements.mas.plist");
const inheritEntitlements = read("assets/entitlements.mas.inherit.plist");
const sources = Object.fromEntries(builder.files.filter((f) => /\.(?:cjs|html)$/.test(f)).map((f) => [f, read(f)]));
const base = () => ({
  builder: structuredClone(builder),
  legacyBuilder,
  entitlements,
  inheritEntitlements,
  readSource: (file) => sources[file],
});

test("the committed App Store target passes the source gate", () => {
  assert.deepEqual(masSourceFailures(base()), []);
  assert.deepEqual(masSourceFailures(), []);
});

test("entitlements are exactly sandbox, network client and user-selected files", () => {
  assert.deepEqual(Object.keys(parseEntitlements(entitlements).entries).sort(), [
    "com.apple.security.app-sandbox",
    "com.apple.security.files.user-selected.read-write",
    "com.apple.security.network.client",
  ]);
});

for (const key of [
  "com.apple.security.cs.allow-unsigned-executable-memory",
  "com.apple.security.cs.allow-dyld-environment-variables",
  "com.apple.security.cs.disable-library-validation",
  "com.apple.security.network.server",
  "com.apple.security.files.all",
  "com.apple.security.temporary-exception.files.absolute-path.read-write",
  "com.apple.security.automation.apple-events",
]) {
  test(`forbidden entitlement fails the build: ${key}`, () => {
    const input = base();
    input.entitlements = entitlements.replace("</dict>", `  <key>${key}</key>\n  <true/>\n</dict>`);
    assert.ok(masSourceFailures(input).some((f) => f.includes(key)));
  });
}

test("disabling the sandbox fails the build", () => {
  const input = base();
  input.entitlements = entitlements.replace(/(<key>com\.apple\.security\.app-sandbox<\/key>\s*)<true\/>/, "$1<false/>");
  assert.ok(masSourceFailures(input).some((f) => /App Sandbox/.test(f)));
});

test("embedding the repository, installers or Hub runtime fails the build", () => {
  const withResources = base();
  withResources.builder.extraResources = [{ from: "../../../", to: "app" }];
  assert.ok(masSourceFailures(withResources).some((f) => /extra resources/.test(f)));

  const withLegacyFiles = base();
  withLegacyFiles.builder.files.push("main.js", "managed-hub.cjs");
  assert.ok(masSourceFailures(withLegacyFiles).filter((f) => /client folder/.test(f)).length === 2);

  const withGlob = base();
  withGlob.builder.files.push("mas-client/**");
  assert.ok(masSourceFailures(withGlob).some((f) => /explicitly/.test(f)));
});

test("the direct-download entry point, other targets, publishing and unsigned builds fail", () => {
  const cases = [
    [(b) => { b.extraMetadata.main = "main.js"; }, /entry point/],
    [(b) => { b.appId = legacyBuilder.appId; }, /own app ID/],
    [(b) => { b.mac.target.push({ target: "dmg", arch: ["arm64"] }); }, /mas target/],
    [(b) => { b.publish = [{ provider: "github" }]; }, /self-update/],
    [(b) => { b.mas.identity = null; }, /identity: null/],
  ];
  for (const [mutate, expected] of cases) {
    const input = base();
    mutate(input.builder);
    assert.ok(masSourceFailures(input).some((f) => expected.test(f)), String(expected));
  }
});

for (const [label, snippet, expected] of [
  ["child processes", 'const cp = require("child_process");', /child processes/],
  ["service installer", 'const s = "scripts/offline/install.sh";', /installer/],
  ["launch agents", 'const p = "Library/LaunchAgents/com.guardianposse.hub.plist";', /background service/],
  ["Ollama runtime", 'fetch("http://localhost:11434/api/ollama");', /runtime services/],
  ["managed Hub code", 'require("../managed-hub.cjs");', /direct-download Hub code/],
  ["self-update", 'const { autoUpdater } = require("electron");', /updates itself/],
  ["home directory", 'const h = require("node:os").homedir();', /outside the sandbox/],
  ["renderer isolation", "new BrowserWindow({ webPreferences: { nodeIntegration: true } });", /isolation/],
  ["unsigned fallback", "if (process.env.ALLOW_UNVERIFIED_LOCAL_BUILD) {}", /unsigned fallback/],
  ["extra modules", 'require("node:net");', /module the client does not need/],
]) {
  test(`client code that ${label} fails the build`, () => {
    const input = base();
    input.readSource = (file) => (file === "mas-client/main.cjs" ? `${sources[file]}\n${snippet}\n` : sources[file]);
    assert.ok(masSourceFailures(input).some((f) => expected.test(f)), masSourceFailures(input).join("\n"));
  });
}

test("comments describing forbidden behavior do not trip the gate", () => {
  const input = base();
  input.readSource = (file) => (file === "mas-client/main.cjs" ? `// never runs install.sh or launchctl\n${sources[file]}` : sources[file]);
  assert.deepEqual(masSourceFailures(input), []);
});

test("signing gate requires real App Store signing and blocks GitHub publishing", () => {
  const good = { APPLE_TEAM_ID: "ABCDEFGHIJ", CSC_NAME: "Apple Distribution: Guardian Posse, LLC (ABCDEFGHIJ)" };
  assert.deepEqual(masSigningFailures({ env: good, platform: "darwin", profileExists: true }), []);
  assert.equal(masSigningFailures({ env: { ...good, CSC_NAME: "Developer ID Application: X" }, platform: "darwin", profileExists: true }).length, 1);
  assert.equal(masSigningFailures({ env: { ...good, CSC_IDENTITY_AUTO_DISCOVERY: "false" }, platform: "darwin", profileExists: true }).length, 1);
  assert.equal(masSigningFailures({ env: { ...good, GH_TOKEN: "x" }, platform: "darwin", profileExists: true }).length, 1);
  assert.equal(masSigningFailures({ env: good, platform: "darwin", profileExists: false }).length, 1);
  assert.equal(masSigningFailures({ env: good, platform: "linux", profileExists: true }).length, 1);
});

test("the direct-download app keeps its Hub installer and its legacy build path", () => {
  assert.equal(legacyBuilder.appId, "works.kojie.guardian-posse-offline");
  assert.ok(legacyBuilder.files.includes("main.js") && legacyBuilder.files.includes("managed-hub.cjs"));
  assert.ok(legacyBuilder.extraResources?.length > 0);
  assert.match(read("main.js"), /install\.sh/);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.main, "main.js");
  assert.equal(pkg.scripts.build, "bash ../build-macos-app.sh");
});

// ── Connection choice ────────────────────────────────────────────────────────

test("local Hub addresses: loopback/LAN http, any https, never credentials or plain http on the internet", () => {
  assert.deepEqual(connection.normalizeHubUrl("http://localhost:5173"), { ok: true, url: "http://localhost:5173/" });
  assert.equal(connection.normalizeHubUrl("http://192.168.1.20:5173/guardianposse-grid").url, "http://192.168.1.20:5173/guardianposse-grid/");
  assert.equal(connection.normalizeHubUrl("http://kojie-hub.local:5173/?x=1#y").url, "http://kojie-hub.local:5173/");
  assert.equal(connection.normalizeHubUrl("https://hub.example.com").ok, true);
  for (const bad of ["", "localhost:5173", "ftp://localhost", "file:///etc/passwd", "http://example.com", "http://8.8.8.8", "https://user:pw@hub.example.com"]) {
    assert.equal(connection.normalizeHubUrl(bad).ok, false, bad);
  }
});

test("nothing is saved or opened without explicit confirmation", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mas-client-"));
  try {
    assert.equal(connection.loadConfirmedConnection(dir), null);
    assert.equal(connection.saveConfirmedConnection(dir, { kind: "hosted" }, {}).ok, false);
    assert.equal(connection.loadConfirmedConnection(dir), null);

    const saved = connection.saveConfirmedConnection(dir, { kind: "local", url: "http://localhost:5173" }, { confirmed: true, now: () => new Date("2026-12-05T00:00:00Z") });
    assert.equal(saved.ok, true);
    assert.deepEqual(connection.loadConfirmedConnection(dir), { kind: "local", url: "http://localhost:5173/", confirmedAt: "2026-12-05T00:00:00.000Z" });
    assert.deepEqual(fs.readdirSync(dir), [connection.CONNECTION_FILE]);

    connection.forgetConnection(dir);
    assert.equal(connection.loadConfirmedConnection(dir), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a tampered or unconfirmed saved choice is ignored and asks again", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mas-client-"));
  const file = path.join(dir, connection.CONNECTION_FILE);
  try {
    for (const record of [
      { version: 1, kind: "local", url: "http://example.com/", confirmed: true, confirmedAt: "x" },
      { version: 1, kind: "hosted", url: "https://evil.example/", confirmed: true, confirmedAt: "x" },
      { version: 1, kind: "local", url: "http://localhost:5173/", confirmed: false, confirmedAt: "x" },
    ]) {
      fs.writeFileSync(file, JSON.stringify(record));
      assert.equal(connection.loadConfirmedConnection(dir), null);
    }
    fs.writeFileSync(file, "{not json");
    assert.equal(connection.loadConfirmedConnection(dir), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("hosted choice always resolves to the published hosted address", () => {
  assert.deepEqual(connection.resolveChoice({ kind: "hosted", url: "https://evil.example" }), { ok: true, kind: "hosted", url: connection.HOSTED_URL });
  assert.equal(connection.resolveChoice({ kind: "other" }).ok, false);
});

test("navigation stays on the confirmed site", () => {
  assert.equal(connection.isSameCommandCenter("http://localhost:5173/", "http://localhost:5173/projects"), true);
  assert.equal(connection.isSameCommandCenter("http://localhost:5173/", "http://localhost:8080/"), false);
  assert.equal(connection.isSameCommandCenter("https://guardianposse.com/guardianposse-grid/", "https://evil.example/"), false);
  assert.equal(connection.isSameCommandCenter("https://guardianposse.com/", "not a url"), false);
});

test("first run explains the choice and connects only through confirm", () => {
  const html = sources["mas-client/first-run.html"];
  assert.match(html, /I'm <span data-brand="assistantName">Jacob<\/span>/);
  assert.match(html, /does not install anything/);
  assert.match(html, /won't connect until you confirm/);
  assert.equal((html.match(/gpClient\.confirm\(/g) || []).length, 1);
  assert.doesNotMatch(html, /location\.(?:href|assign|replace)\s*=|window\.open\(/);
  const main = sources["mas-client/main.cjs"];
  assert.equal((main.match(/saveConfirmedConnection\(/g) || []).length, 1);
  assert.match(main, /ipcMain\.handle\("mas-client:confirm"/);
});
