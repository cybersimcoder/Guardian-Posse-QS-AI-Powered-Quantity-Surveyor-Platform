#!/usr/bin/env node
// Optional, per-user links to commissioned local tools. Never installs/starts
// products, changes auth, or uses a cloud URL as a fallback.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { ordinary, rootPath, settings, powershell } from "./lifecycle/windows-session.mjs";

const script = fileURLToPath(import.meta.url);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const labels = { hub: "Guardian Posse Hub", jacob: "Jacob", spiderclaw: "SpiderClaw", "white-label": "White-label Workspace", nucleus: "Nucleus" };
const directory = root => path.join(root, ".guardian-posse/operator");
const recordFile = root => path.join(directory(root), "entrypoints.json");
const quote = text => { if (/["\\$`%\x00-\x1f\x7f]/.test(text)) throw Error("UNSAFE_DESKTOP_PATH"); return `"${text}"`; };
const shellQuote = text => `'${text.replaceAll("'", "'\\''")}'`;
const winQuote = text => { if (/["\r\n\x00]/.test(text)) throw Error("UNSAFE_SHORTCUT_PATH"); return `"${text}"`; };
function exists(file) { try { fs.lstatSync(file); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } }
export function localUrl(raw) {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
      url.username || url.password || url.hash || /[\x00-\x20\x7f]/.test(raw)) throw Error("LOOPBACK_APP_URL_REQUIRED");
  return url.href;
}
function shortcut(action, spec) {
  execFileSync(powershell(), ["-NoProfile", "-NonInteractive", "-File", path.join(path.dirname(script), "lifecycle/windows-shortcut.ps1")],
    { input: JSON.stringify({ action, ...spec }), stdio: ["pipe", "pipe", "pipe"], windowsHide: true, timeout: 10000 });
}
function safeDirectory(folder) {
  // Require all ancestors to be real directories; do not follow user symlinks.
  const missing = [];
  for (let at = folder; !fs.existsSync(at); at = path.dirname(at)) missing.unshift(at);
  let at = missing.length ? path.dirname(missing[0]) : folder;
  for (;;) {
    const stat = fs.lstatSync(at);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error("UNSAFE_ENTRYPOINT_DIRECTORY");
    if (at === path.dirname(at)) break;
    at = path.dirname(at);
  }
  for (const item of missing) fs.mkdirSync(item, { mode: 0o700 });
  ordinary(folder, true);
}
export function integrationPlan(root, apps, { platform = process.platform, home = os.homedir(), desktop, programs, dataHome } = {}) {
  const common = [["help", "Guardian Posse QuickStart"], ...Object.keys(apps).map(key => [key, labels[key]])];
  // No Start Hub entry until real application teardown is qualified.
  const entries = [];
  for (const [key, name] of common) {
    const args = [path.join(root, "scripts/offline/operator-entrypoints.mjs"), "open", "--root", root, "--app", key];
    if (platform === "win32") {
      if (!desktop || !programs) throw Error("WINDOWS_PROFILE_FOLDERS_REQUIRED");
      for (const folder of [desktop, programs]) entries.push({ kind: "lnk", path: path.join(folder, `${name}.lnk`),
        target: process.execPath, arguments: args.map(winQuote).join(" "), cwd: root });
    } else if (platform === "darwin") {
      const app = path.join(home, "Applications", `${name}.app`);
      const plist = `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>launch</string><key>CFBundleIdentifier</key><string>com.guardianposse.operator.${key}</string></dict></plist>\n`;
      entries.push({ kind: "file", path: path.join(app, "Contents/Info.plist"), content: plist, mode: 0o644 });
      entries.push({ kind: "file", path: path.join(app, "Contents/MacOS/launch"),
        content: `#!/bin/sh\nexec ${[process.execPath, ...args].map(shellQuote).join(" ")}\n`, mode: 0o755 });
    } else if (platform === "linux") {
      const content = `[Desktop Entry]\nType=Application\nName=${name}\nComment=Open the installed local Guardian Posse tool or manual\nExec=${[process.execPath, ...args].map(quote).join(" ")}\nIcon=${directory(root)}/guardian-posse.svg\nTerminal=false\nCategories=Utility;\n`;
      entries.push({ kind: "file", path: path.join(dataHome || path.join(home, ".local/share"), "applications", `guardian-posse-${key}.desktop`), content, mode: 0o755 });
    } else throw Error("UNSUPPORTED_OPERATOR_PLATFORM");
  }
  return entries;
}
function load(root) {
  ordinary(recordFile(root));
  const record = JSON.parse(fs.readFileSync(recordFile(root), "utf8"));
  if (record.schema !== 1 || record.root !== root || record.node !== process.execPath || record.script !== script)
    throw Error("ENTRYPOINT_INSTALLATION_BINDING_CHANGED");
  // Derive the allowed entry list rather than trusting stored arbitrary paths.
  const expected = record.headless ? [] : integrationPlan(root, record.apps, record.folders);
  if (JSON.stringify(record.entries) !== JSON.stringify(expected)) throw Error("ENTRYPOINT_MANIFEST_CHANGED");
  return record;
}
export function verify(root, { checkShortcut = shortcut } = {}) {
  const record = load(root);
  for (const [name, digest] of Object.entries(record.files)) {
    if (!["manual.html", "guardian-posse.svg"].includes(name)) throw Error("UNKNOWN_MANAGED_FILE");
    const file = path.join(directory(root), name); ordinary(file);
    if (hash(fs.readFileSync(file)) !== digest) throw Error("LOCAL_MANUAL_OR_ICON_CHANGED");
  }
  if (record.removed) return record;
  for (const entry of record.entries) {
    ordinary(entry.path);
    if (entry.kind === "lnk") checkShortcut("verify", entry);
    else if (fs.readFileSync(entry.path, "utf8") !== entry.content ||
        (process.platform !== "win32" && (fs.statSync(entry.path).mode & 0o111) !== (entry.mode & 0o111))) throw Error("ENTRYPOINT_CHANGED");
  }
  return record;
}
export function install(root, options, adapter = {}) {
  if (!adapter.folders && path.resolve(root, "scripts/offline/operator-entrypoints.mjs") !== script)
    throw Error("RUN_ENTRYPOINT_INSTALLER_FROM_VERIFIED_INSTALLED_ROOT");
  const apps = { hub: localUrl(options.url) };
  const config = settings(root);
  if (Number(new URL(apps.hub).port || (new URL(apps.hub).protocol === "https:" ? 443 : 80)) !== config.GUARDIAN_PORT)
    throw Error("HUB_URL_MUST_MATCH_COMMISSIONED_GUARDIAN_PORT");
  for (const spec of options.apps || []) {
    const at = spec.indexOf("="), key = spec.slice(0, at);
    if (at < 1 || !labels[key] || key === "hub" || apps[key]) throw Error("INVALID_OR_DUPLICATE_INSTALLED_PRODUCT");
    if (key === "jacob") throw Error("USE_EXISTING_NATIVE_JACOB_INSTALLER");
    apps[key] = localUrl(spec.slice(at + 1));
  }
  ordinary(options.manual);
  const manual = fs.readFileSync(options.manual);
  if (!/^[a-f0-9]{64}$/.test(options.manualHash || "") || hash(manual) !== options.manualHash ||
      !manual.toString("utf8").includes("GP-OPS-001")) throw Error("APPROVED_MANUAL_HASH_REQUIRED");
  const folders = adapter.folders || { platform: process.platform, home: os.homedir(),
    desktop: options.desktop, programs: options.programs, dataHome: process.env.XDG_DATA_HOME };
  if (!options.headless && folders.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY && !adapter.folders)
    throw Error("NO_GUI_USE_HEADLESS");
  const entries = options.headless ? [] : integrationPlan(root, apps, folders);
  if (fs.existsSync(recordFile(root))) {
    const previous = verify(root, adapter);
    if (previous.removed || JSON.stringify(previous.apps) !== JSON.stringify(apps) ||
        JSON.stringify(previous.entries) !== JSON.stringify(entries) || previous.files["manual.html"] !== options.manualHash)
      throw Error("DIFFERENT_ENTRYPOINT_INSTALLATION_PRESERVED");
    return { status: "ALREADY_INSTALLED", headless: previous.headless };
  }
  const dir = directory(root);
  if (fs.existsSync(dir)) throw Error("OPERATOR_DIRECTORY_OCCUPIED");
  // Check all shortcut destinations before installing anything.
  for (const entry of entries) if (exists(entry.path)) throw Error("ENTRYPOINT_OCCUPIED");
  safeDirectory(path.dirname(dir));
  fs.mkdirSync(dir, { mode: 0o700 });
  const icon = fs.readFileSync(path.join(path.dirname(script), "guardian-posse-pi-launcher.svg"));
  const record = { schema: 1, root, node: process.execPath, script, apps, folders, entries, headless: !!options.headless,
    files: { "manual.html": hash(manual), "guardian-posse.svg": hash(icon) } };
  fs.writeFileSync(path.join(dir, "manual.html"), manual, { flag: "wx", mode: 0o600 });
  fs.writeFileSync(path.join(dir, "guardian-posse.svg"), icon, { flag: "wx", mode: 0o644 });
  fs.writeFileSync(recordFile(root), JSON.stringify(record), { flag: "wx", mode: 0o600 });
  try {
    for (const entry of entries) {
      safeDirectory(path.dirname(entry.path));
      if (entry.kind === "lnk") (adapter.checkShortcut || shortcut)("create", entry);
      else fs.writeFileSync(entry.path, entry.content, { flag: "wx", mode: entry.mode });
    }
    verify(root, adapter);
    return { status: "INSTALLED", headless: !!options.headless };
  } catch {
    // Retain custody and the manifest for explicit inspection; never recursively
    // delete a partially created directory or a shortcut whose ownership is unknown.
    throw Error("ENTRYPOINT_INSTALL_INCOMPLETE_REVIEW_MANIFEST");
  }
}
export function remove(root, apply = false, adapter = {}) {
  const record = verify(root, adapter);
  if (!apply || record.removed) return { status: record.removed ? "ALREADY_REMOVED_DATA_PRESERVED" : "PREVIEW", shortcutCount: record.entries.length };
  for (const entry of record.entries) {
    if (entry.kind === "lnk") (adapter.checkShortcut || shortcut)("remove", entry);
    else {
      // Recheck immediately before removal. Keep .app directories and all docs.
      ordinary(entry.path);
      if (fs.readFileSync(entry.path, "utf8") !== entry.content) throw Error("ENTRYPOINT_CHANGED");
      fs.unlinkSync(entry.path);
    }
  }
  if (record.folders.platform === "darwin") {
    const folders = new Set(record.entries.flatMap(entry => [path.dirname(entry.path), path.dirname(path.dirname(entry.path))]));
    // Only empty, known bundle directories are removed. Unexpected files remain.
    for (const folder of [...folders].sort((a, b) => b.length - a.length)) {
      try { fs.rmdirSync(folder); } catch (error) { if (!["ENOTEMPTY", "ENOENT"].includes(error.code)) throw error; }
    }
    for (const entry of record.entries.filter(entry => entry.path.endsWith("Contents/Info.plist"))) {
      try { fs.rmdirSync(path.dirname(path.dirname(entry.path))); } catch (error) { if (!["ENOTEMPTY", "ENOENT"].includes(error.code)) throw error; }
    }
  }
  record.removed = true;
  fs.writeFileSync(recordFile(root), JSON.stringify(record), { mode: 0o600 });
  return { status: "SHORTCUTS_REMOVED_DATA_PRESERVED", retainedManual: true };
}
export async function open(root, key, opener) {
  const record = verify(root);
  if (record.removed) throw Error("ENTRYPOINTS_REMOVED_REVIEW_REACTIVATION");
  let target;
  if (key === "help") target = pathToFileURL(path.join(directory(root), "manual.html")).href;
  else {
    target = localUrl(record.apps[key]);
    let current = target;
    for (let redirects = 0; ; redirects++) {
      if (redirects > 5) throw Error("LOCAL_APP_REDIRECT_LOOP");
      const response = await fetch(current, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(3000) });
      if (response.status >= 300 && response.status < 400) {
        if (!response.headers.get("location")) throw Error("LOCAL_APP_REDIRECT_INVALID");
        const redirect = new URL(response.headers.get("location"), current);
        if (redirect.origin !== new URL(target).origin || redirect.username || redirect.password) throw Error("LOCAL_APP_REDIRECTED_OUTSIDE_CUSTODY");
        current = redirect.href;
      } else {
        if (![200, 401, 403].includes(response.status)) throw Error("LOCAL_APP_NOT_AVAILABLE");
        if (response.status === 200 && !response.headers.get("content-type")?.includes("text/html"))
          throw Error("LOCAL_APP_URL_IS_NOT_A_GUI");
        break;
      }
    }
  }
  if (opener) return opener(target);
  const exe = process.platform === "darwin" ? "/usr/bin/open" : process.platform === "win32"
    ? path.join(process.env.SystemRoot, "explorer.exe") : "xdg-open";
  await new Promise((resolve, reject) => {
    const child = spawn(exe, [target], { stdio: "ignore", windowsHide: true });
    child.once("error", reject); child.once("exit", code => code === 0 ? resolve() : reject(Error("DESKTOP_OPENER_FAILED")));
  });
}
async function main(args) {
  const requestedAction = args[0];
  try {
    const action = args.shift(), options = { apps: [] };
    while (args.length) {
      const flag = args.shift();
      if (["--headless", "--apply", "--confirm-shortcut-removal"].includes(flag)) options[flag.slice(2)] = true;
      else if (["--root", "--url", "--manual", "--manual-hash", "--app", "--desktop", "--programs"].includes(flag) && args[0]) {
        const value = args.shift();
        if (flag === "--app" && action === "install") options.apps.push(value);
        else options[flag.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
      } else throw Error("INVALID_ARGUMENT");
    }
    const root = rootPath(options.root || path.resolve(path.dirname(script), "../.."));
    let result;
    if (action === "install") result = install(root, options);
    else if (action === "verify") { verify(root); result = { status: "VERIFIED_ENTRYPOINTS_NOT_PRODUCT_ACCEPTANCE" }; }
    else if (action === "remove") {
      if (options.apply && !options["confirm-shortcut-removal"]) throw Error("CONFIRM_SHORTCUT_REMOVAL_REQUIRED");
      result = remove(root, !!options.apply);
    } else if (action === "open") { await open(root, options.app); return; }
    else throw Error("CHOOSE_INSTALL_VERIFY_OPEN_OR_REMOVE");
    console.log(JSON.stringify(result));
  } catch (error) {
    const code = /^[A-Z0-9_]+$/.test(error.message) ? error.message : "CHECK_LOCAL_INSTALLATION_AND_APPROVED_START_PROCEDURE";
    console.error(JSON.stringify({ status: "REFUSED_OR_INCOMPLETE", code }));
    if (requestedAction === "open" && process.platform === "darwin") {
      // A Finder .app has no terminal: make the refusal visible without exposing
      // private configuration, URLs, or raw subprocess error text.
      spawn("/usr/bin/osascript", ["-e", 'display alert "Guardian Posse could not open the local tool" message "Open Guardian Posse QuickStart and check the approved local startup procedure. No cloud fallback was opened."'],
        { stdio: "ignore" }).on("error", () => {});
    } else if (requestedAction === "open" && process.platform === "linux") {
      spawn("notify-send", ["Guardian Posse", "Local tool unavailable. Open the local QuickStart and check the approved startup procedure. No cloud fallback was opened."],
        { stdio: "ignore" }).on("error", () => {});
    }
    process.exitCode = 1;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === script) await main(process.argv.slice(2));
