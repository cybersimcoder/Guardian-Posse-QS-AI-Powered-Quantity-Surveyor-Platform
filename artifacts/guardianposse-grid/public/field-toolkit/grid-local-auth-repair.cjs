#!/usr/bin/env node
"use strict";

// Operator-directed UI source repair, not a signed release or installation
// acceptance. No API process, credentials, accounts or service definitions change.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const EXPECTED = {
  header: "b07d667e0e34d516b959026020b50da93c7dce37f96989860c1560b8fd76599c",
  app: "554725125cdbc862acd6cebb53d805a80d82b82f2cf6a6ac30ce0d4638dd701e",
};
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
function once(text, pattern, replacement, label) {
  const matches = [...text.matchAll(new RegExp(pattern.source, "g"))];
  if (matches.length !== 1) throw Error(`Unrecognized ${label}; no repair is authorized.`);
  return text.replace(pattern, replacement);
}
function patchSources(header, app) {
  const wrapper = `function ClerkHeader() {
  const { isSignedIn } = useUser();
  const { openSignIn, openSignUp } = useClerk();
  return <HeaderView isSignedIn={!!isSignedIn}
    openSignIn={() => openSignIn()} openSignUp={() => openSignUp()} localIdentity={false} />;
}

export function Header() {
  const native = LOCAL_HUB_MODE || import.meta.env.VITE_GP_AUTH_MODE === "local";
  if (!native && import.meta.env.VITE_CLERK_PUBLISHABLE_KEY) return <ClerkHeader />;
  const account = () => window.location.assign(\`\${import.meta.env.BASE_URL}platform-login\`);
  const setup = () => window.location.assign(\`\${import.meta.env.BASE_URL}platform-setup\`);
  return <HeaderView isSignedIn={false} openSignIn={account} openSignUp={setup} localIdentity />;
}

function HeaderView({ isSignedIn, openSignIn, openSignUp, localIdentity }: {
  isSignedIn: boolean;
  openSignIn: (options?: object) => void;
  openSignUp: (options?: object) => void;
  localIdentity: boolean;
}) {`;
  if (header.includes('from "@/lib/api"') || header.includes("from '@/lib/api'")) {
    throw Error("Unexpected Header API import; no repair is authorized.");
  }
  header = 'import { LOCAL_HUB_MODE } from "@/lib/api";\n' + once(header,
    /export function Header\(\) \{\s*const \{ isSignedIn \} = useUser\(\);\s*const \{ openSignIn, openSignUp \} = useClerk\(\);/,
    wrapper, "Header bootstrap");
  header = once(header,
    /(function handleProofsClick\([^)]*\) \{\s*)if \(!isSignedIn\)/,
    "$1if (!isSignedIn && !localIdentity)", "local navigation guard");
  app = once(app,
    /const (configuredClerkPubKey|clerkPubKey) = import\.meta\.env\.VITE_CLERK_PUBLISHABLE_KEY( as string \| undefined)?;/,
    'const $1 = (LOCAL_HUB_MODE || import.meta.env.VITE_GP_AUTH_MODE === "local") ? undefined : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY$2;',
    "Clerk key selection");
  if (!app.includes('import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api"')) {
    throw Error("Unrecognized App local API import; no repair is authorized.");
  }
  app = once(app, /if \(!clerkPubKey\) return <AppInner \/>;/,
    'if (LOCAL_HUB_MODE || import.meta.env.VITE_GP_AUTH_MODE === "local") return <AppInner />;\n  if (!clerkPubKey) return <AppInner />;',
    "local provider selection");
  return { header, app };
}
function installedSettings(publicDir) {
  const assets = path.join(publicDir, "assets");
  if (fs.lstatSync(assets).isSymbolicLink()) throw Error("Linked assets are not supported.");
  const ports = new Set(), modes = new Set(), auth = new Set();
  let total = 0;
  for (const name of fs.readdirSync(assets).filter(n => /\.m?js$/.test(n))) {
    const file = path.join(assets, name), stat = fs.lstatSync(file);
    total += stat.size;
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 20e6 || total > 160e6) {
      throw Error("Unexpected installed asset inventory; nothing changed.");
    }
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/["']?VITE_LOCAL_HUB_API_PORT["']?\s*:\s*["'](\d{1,5})["']/g)) ports.add(m[1]);
    for (const m of text.matchAll(/["']?VITE_GP_LOCAL_OPERATOR_ACCESS["']?\s*:\s*["']([^"']*)["']/g)) modes.add(m[1]);
    for (const m of text.matchAll(/["']?VITE_GP_AUTH_MODE["']?\s*:\s*["']([^"']*)["']/g)) auth.add(m[1]);
  }
  if (ports.size !== 1 || auth.size !== 1 || !auth.has("local") || modes.size !== 1) {
    throw Error("Existing native API/operator settings cannot be established uniquely. Nothing changed; do not guess a port or rerun the Hub installer.");
  }
  const apiPort = [...ports][0], operator = [...modes][0];
  if (+apiPort < 1 || +apiPort > 65535 || !["loopback", "disabled"].includes(operator)) {
    throw Error("Unsupported existing native settings; nothing changed.");
  }
  return { apiPort, operator };
}
function localAccountSettings(args) {
  if (!args.length) return null;
  const match = args[1]?.match(/^--api-port=([1-9]\d{0,4})$/);
  if (args.length !== 2 || args[0] !== "--local-account" || !match || +match[1] > 65535) {
    throw Error("Expected --local-account --api-port=<configured API port>; nothing changed.");
  }
  // Explicit human-account UI mode, not a guessed machine-operator policy.
  return { apiPort: match[1], operator: "disabled" };
}
async function verifyLocalApi(apiPort, fetcher = fetch) {
  if (!/^[1-9]\d{0,4}$/.test(apiPort) || +apiPort > 65535) throw Error("Invalid local API port.");
  const response = await fetcher(`http://127.0.0.1:${apiPort}/api/platform/setup-status`, {
    method: "GET", redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json") || !response.body) {
    throw Error("The configured local account API did not return JSON successfully; no source or UI files changed.");
  }
  const reader = response.body.getReader(), chunks = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 65536) {
      await reader.cancel();
      throw Error("Unexpected local API response size; no source or UI files changed.");
    }
    chunks.push(value);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Error("Invalid local account API response; no source or UI files changed."); }
  if (typeof body?.setupComplete !== "boolean") {
    throw Error("The configured port did not return the local account setup contract; no source or UI files changed.");
  }
  return { setupComplete: body.setupComplete };
}
function ordinary(file, directory = false) {
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || fs.realpathSync(file) !== path.resolve(file) ||
      !(directory ? stat.isDirectory() : stat.isFile())) {
    throw Error("Unexpected file or directory type; nothing changed.");
  }
}
async function run(root, args = []) {
  if (process.platform !== "darwin") throw Error("This field repair is for the reported Mac only.");
  const realRoot = fs.realpathSync(root);
  if (path.resolve(root) !== realRoot) throw Error("Use the physical repository path, not a symlink.");
  const grid = path.join(realRoot, "artifacts/atombeam-grid");
  const headerFile = path.join(grid, "src/components/Header.tsx");
  const appFile = path.join(grid, "src/App.tsx");
  const publicDir = path.join(grid, "dist/public");
  for (const file of [headerFile, appFile]) ordinary(file);
  ordinary(publicDir, true);
  const header = fs.readFileSync(headerFile, "utf8"), app = fs.readFileSync(appFile, "utf8");
  if (sha(header) !== EXPECTED.header || sha(app) !== EXPECTED.app) {
    const snapshot = { headerHash: sha(header), appHash: sha(app) };
    try { patchSources(header, app); snapshot.patchShape = "recognized"; }
    catch (error) { snapshot.patchShape = error.message; }
    try { snapshot.installedSettings = installedSettings(publicDir); }
    catch (error) { snapshot.installedSettings = error.message; }
    console.log("ACTIVE GRID SNAPSHOT: " + JSON.stringify(snapshot));
    throw Error("Active source hashes differ from the previously reported checkout. No source or UI files changed. Return the ACTIVE GRID SNAPSHOT line; do not force this repair.");
  }
  const selected = localAccountSettings(args);
  const settings = selected ?? installedSettings(publicDir);
  const patched = patchSources(header, app); // All source assertions precede writes.
  const accountState = await verifyLocalApi(settings.apiPort);
  console.log("Local account API responded. No accounts or authentication settings were changed.");
  if (!accountState.setupComplete) console.log("Local account setup is incomplete; the UI may open account setup rather than sign-in.");
  const tools = spawnSync("pnpm", ["--version"], { cwd: realRoot, encoding: "utf8", timeout: 10000 });
  if (tools.error || tools.status !== 0) throw Error("pnpm is unavailable; nothing changed.");
  const backup = fs.mkdtempSync(path.join(grid, "dist/grid-auth-backup-"));
  const stage = fs.mkdtempSync(path.join(grid, ".grid-auth-stage-"));
  fs.writeFileSync(path.join(backup, "Header.tsx"), header, { mode: 0o600 });
  fs.writeFileSync(path.join(backup, "App.tsx"), app, { mode: 0o600 });
  let oldUiMoved = false, newUiInstalled = false;
  try {
    fs.writeFileSync(headerFile, patched.header);
    fs.writeFileSync(appFile, patched.app);
    console.log(selected
      ? `Building only Grid for API port ${settings.apiPort}, local-account sign-in, and no automatic operator access.`
      : `Building only Grid; preserving API port ${settings.apiPort} and operator mode ${settings.operator}.`);
    const result = spawnSync("pnpm", ["--filter", "@workspace/atombeam-grid", "exec",
      "vite", "build", "--config", "vite.config.ts", "--outDir", stage, "--emptyOutDir"], {
      cwd: realRoot, stdio: "inherit", timeout: 300000, detached: true,
      env: { ...process.env, PORT: "5176", BASE_PATH: "/guardianposse-grid/",
        VITE_LOCAL_HUB_API_PORT: settings.apiPort, VITE_GP_AUTH_MODE: "local",
        VITE_GP_LOCAL_OPERATOR_ACCESS: settings.operator, VITE_CLERK_PUBLISHABLE_KEY: "" },
    });
    if (result.error && result.pid) {
      try { process.kill(-result.pid, "SIGKILL"); }
      catch (error) { if (error.code !== "ESRCH") throw Error("Build process-group cleanup failed; retain the backup."); }
    }
    if (result.error || result.status !== 0) throw Error("Grid build failed; restoring the original sources.");
    ordinary(path.join(stage, "index.html"));
    const index = fs.readFileSync(path.join(stage, "index.html"), "utf8");
    if (!index.includes("/guardianposse-grid/assets/")) throw Error("Unexpected built UI base path.");
    const marker = path.join(publicDir, ".hub-base-path");
    if (fs.existsSync(marker)) {
      ordinary(marker);
      fs.copyFileSync(marker, path.join(stage, ".hub-base-path"));
    }
    if (sha(fs.readFileSync(headerFile, "utf8")) !== sha(patched.header) ||
        sha(fs.readFileSync(appFile, "utf8")) !== sha(patched.app)) throw Error("Source changed concurrently; refusing UI replacement.");
    fs.renameSync(publicDir, path.join(backup, "public"));
    oldUiMoved = true;
    fs.renameSync(stage, publicDir);
    newUiInstalled = true;
    console.log("Grid-only UI repair installed. No API restart, account change or credential change was made.");
    console.log(`Backup: ${backup}`);
    console.log("Reload http://localhost:5176/guardianposse-grid/platform-login");
    console.log("This repairs UI availability; it is not native workflow acceptance or a signed product release.");
  } catch (error) {
    if (!newUiInstalled) {
      if (oldUiMoved) fs.renameSync(path.join(backup, "public"), publicDir);
      // Do not overwrite a concurrent source edit during recovery.
      if (fs.readFileSync(headerFile, "utf8") === patched.header) fs.writeFileSync(headerFile, header);
      if (fs.readFileSync(appFile, "utf8") === patched.app) fs.writeFileSync(appFile, app);
    }
    throw error;
  } finally {
    if (!newUiInstalled && fs.existsSync(stage)) fs.rmSync(stage, { recursive: true });
  }
}
module.exports = { patchSources, installedSettings, localAccountSettings, verifyLocalApi };
if (require.main === module) {
  run(process.cwd(), process.argv.slice(2))
    .catch(error => { console.error(`STOP: ${error.message}`); process.exitCode = 1; });
}
