"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { configure } = require("./configure-local-hub-auth.cjs");
function fixture(text, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-auth-fixture-"));
  try {
    const file = path.join(dir, ".env.offline");
    fs.writeFileSync(file, text, { mode: 0o600 });
    fn(file, dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test("first boot provisions once without printing or bundling a Clerk secret", () => fixture("PORT=18080\n", file => {
  assert.deepEqual(configure(file, {}), { mode: "local", sessionSecret: "PROVISIONED", accounts: "UNCHANGED" });
  const first = fs.readFileSync(file, "utf8");
  assert.match(first, /^SESSION_SECRET=[a-f0-9]{64}$/m);
  assert.match(first, /^VITE_GP_AUTH_MODE=local$/m);
  assert.match(first, /^GP_AUTH_MODE=local$/m);
  configure(file, {});
  assert.equal(fs.readFileSync(file, "utf8"), first);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
}));
test("updates preserve existing keys and unrelated configuration exactly", () => fixture(
  "SESSION_SECRET='fixture-existing-key-only'\nVITE_CLERK_PUBLISHABLE_KEY=fixture-public\nDATABASE_URL=fixture\nGP_AUTH_MODE=clerk\nVITE_GP_AUTH_MODE=clerk\n",
  file => {
    const result = configure(file, { SESSION_SECRET: "fixture-different-key" });
    assert.equal(result.sessionSecret, "PRESERVED");
    const text = fs.readFileSync(file, "utf8");
    assert.match(text, /SESSION_SECRET='fixture-existing-key-only'/);
    assert.match(text, /VITE_CLERK_PUBLISHABLE_KEY=fixture-public/);
    assert.match(text, /DATABASE_URL=fixture/);
    assert.match(text, /VITE_GP_AUTH_MODE=local/);
    assert.match(text, /^GP_AUTH_MODE=local$/m);
}));
test("an existing inherited signing key is retained rather than rotated", () => fixture("SESSION_SECRET=\"\"\n", file => {
  configure(file, { SESSION_SECRET: "fixture-inherited-signing-key" });
  assert.match(fs.readFileSync(file, "utf8"), /SESSION_SECRET=fixture-inherited-signing-key/);
}));
test("ambiguous, read-only and symlink configurations fail without mutation", () => fixture("SESSION_SECRET=a\nSESSION_SECRET=b\n", (file, dir) => {
  const before = fs.readFileSync(file);
  assert.throws(() => configure(file, {}), /Duplicate/);
  assert.deepEqual(fs.readFileSync(file), before);
  fs.chmodSync(file, 0o400);
  assert.throws(() => configure(file, {}), /owner-writable/);
  fs.chmodSync(file, 0o600);
  const link = path.join(dir, "link");
  fs.symlinkSync(file, link);
  assert.throws(() => configure(link, {}), /regular file/);
}));
test("launcher and installer bind local mode without using update-url to reprovision identity", () => {
  const start = fs.readFileSync(path.join(__dirname, "start.sh"), "utf8");
  const install = fs.readFileSync(path.join(__dirname, "install-mac-hub.sh"), "utf8");
  assert.match(start, /export GP_AUTH_MODE="local"/);
  const full = fs.readFileSync(path.join(__dirname, "start-hub-full.sh"), "utf8");
  assert.match(full, /export GP_AUTH_MODE="local"/);
  assert.match(full, /export VITE_GP_AUTH_MODE="\$GP_AUTH_MODE"/);
  assert.match(full, /export VITE_CLERK_PUBLISHABLE_KEY=""/);
  assert.match(full, /node "\$REPO_ROOT\/artifacts\/api-server\/dist\/index\.mjs"/);
  assert.doesNotMatch(full, /node "\$REPO_ROOT\/artifacts\/api-server\/dist\/index\.js"/);
  assert.match(full, /refusing to launch a stale bundle/);
  assert.match(full, /runtime identity and authentication mode are not verified/);
  const windows = fs.readFileSync(path.join(__dirname, "start-windows.ps1"), "utf8");
  assert.match(windows, /\$env:GP_AUTH_MODE = "local"/);
  assert.match(windows, /\$env:VITE_GP_AUTH_MODE = "local"/);
  assert.match(start, /export VITE_GP_AUTH_MODE="\$GP_AUTH_MODE"/);
  assert.match(start, /export GP_LOCAL_OPERATOR_ACCESS="\$\{GP_LOCAL_OPERATOR_ACCESS:-loopback\}"/);
  assert.match(start, /export VITE_GP_LOCAL_OPERATOR_ACCESS="\$GP_LOCAL_OPERATOR_ACCESS"/);
  assert.match(start, /operator:\$\{GP_LOCAL_OPERATOR_ACCESS\}/);
  assert.match(start, /run serve --host 127\.0\.0\.1/);
  assert.match(start, /auth:\$\{GP_AUTH_MODE\}\|operator:\$\{GP_LOCAL_OPERATOR_ACCESS\}\|source:/);
  assert.match(start, /if \[ -z "\$\{SESSION_SECRET:-\}" \]/);
  assert.ok(install.indexOf('configure-local-hub-auth.cjs" "$ENV_FILE"') > install.indexOf('# Early exit for --update-url mode'));
});
test("exported settings are preserved and concurrent provisioning is refused", () => fixture(
  "export SESSION_SECRET='fixture-exported-existing-key'\n", (file) => {
    configure(file, {});
    assert.match(fs.readFileSync(file, "utf8"), /export SESSION_SECRET='fixture-exported-existing-key'/);
    fs.mkdirSync(file + ".auth-lock");
    const before = fs.readFileSync(file);
    assert.throws(() => configure(file, {}), /EEXIST/);
    assert.deepEqual(fs.readFileSync(file), before);
}));
test("shell substitutions are refused rather than executed or replaced", () => fixture("SESSION_SECRET=$(unsafe-command)\n", file => {
  const before = fs.readFileSync(file);
  assert.throws(() => configure(file, {}), /supported literal/);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.equal(fs.existsSync(file + ".auth-lock"), false);
}));
test("source audit inventories every native launcher entry without declaring live access", () => {
  const { audit } = require("./audit-mac-hub-app-access.cjs");
  const report = audit();
  assert.equal(report.applications.length, 11);
  assert.equal(report.accountsInspected, false);
  assert.equal(report.productionReady, false);
  assert.ok(report.applications.every(row => row.sourcePresent && row.sha256.length === 64 &&
    row.nativeLoginAcceptance === "NOT_VERIFIED" && !row.allOperationsOfflineQualified));
});