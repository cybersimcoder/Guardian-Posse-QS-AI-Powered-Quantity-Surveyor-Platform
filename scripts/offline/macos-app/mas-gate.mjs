#!/usr/bin/env node
/**
 * Mac App Store CLIENT build gate.
 *
 * The App Store build must be a sandboxed client only. This gate fails the
 * build if the App Store target could install or run Hub services, carries
 * forbidden entitlements, embeds the repository / Hub runtime, can update
 * itself, or is built without real App Store signing.
 *
 *   node mas-gate.mjs            full gate (source checks + signing inputs) — run before building
 *   node mas-gate.mjs --source   source checks only (used by tests and CI)
 *
 * The direct-download Mac app has its own gate (release-gate.mjs) and is not
 * affected by this file.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { validateBrand } = createRequire(import.meta.url)("./mas-client/brand.cjs");
const LEGACY_APP_ID = "works.kojie.guardian-posse-offline";
const CLIENT_DIR = "mas-client";
const CLIENT_MAIN = `${CLIENT_DIR}/main.cjs`;

/** Exactly these entitlements, all <true/>. Nothing else is allowed. */
export const ALLOWED_ENTITLEMENTS = Object.freeze([
  "com.apple.security.app-sandbox",
  "com.apple.security.network.client",
  "com.apple.security.files.user-selected.read-write",
]);
export const ALLOWED_INHERIT_ENTITLEMENTS = Object.freeze([
  "com.apple.security.app-sandbox",
  "com.apple.security.inherit",
]);

/** Text that must never appear in packaged client code. */
export const FORBIDDEN_SOURCE_PATTERNS = Object.freeze([
  [/child_process/, "runs child processes"],
  [/worker_threads/, "starts worker threads"],
  [/\b(?:spawn|execFile|execSync|exec)\s*\(/, "runs external commands"],
  [/utilityProcess/, "starts an Electron utility process"],
  [/install(?:-mac-hub|-windows(?:-hub)?)?\.(?:sh|ps1)/, "references a Hub/service installer"],
  [/\bstart(?:-windows)?\.(?:sh|ps1|command)\b/, "references a Hub start script"],
  [/launchctl|LaunchAgents|LaunchDaemons|SMAppService|ServiceManagement/, "registers a login/background service"],
  [/\bollama\b|\bpsql\b|\bpg_ctl\b|postgres|\bbrew\b/i, "references Hub runtime services"],
  [/managed-hub|inspectManagedHub|owner-window|setup\.html|model-switcher/, "loads direct-download Hub code"],
  [/electron-updater|autoUpdater/, "updates itself outside the App Store"],
  [/\bos\.homedir\b|homedir\(|["'`]\/(?:Users|Library|Applications|opt|usr\/local)\//, "reaches outside the sandbox container"],
  [/process\.resourcesPath/, "reads an embedded resource tree"],
  [/\.env\.offline/, "reads Hub configuration"],
  [/nodeIntegration:\s*true|contextIsolation:\s*false|webSecurity:\s*false|sandbox:\s*false/, "weakens renderer isolation"],
  [/ALLOW_UNVERIFIED|SKIP_NOTARIZE|CSC_IDENTITY_AUTO_DISCOVERY/, "contains an unsigned fallback path"],
]);

/** Extract <key>…</key><true/|false/> pairs from a simple Apple plist. */
export function parseEntitlements(plistText) {
  const body = String(plistText).replace(/<!--[\s\S]*?-->/g, "");
  const entries = {};
  const re = /<key>\s*([^<]+?)\s*<\/key>\s*<(true|false)\s*\/>/g;
  let match;
  while ((match = re.exec(body))) entries[match[1]] = match[2] === "true";
  const keyCount = (body.match(/<key>/g) || []).length;
  return { entries, unparsedKeys: keyCount - Object.keys(entries).length };
}

function checkEntitlements(label, plistText, allowed, failures) {
  if (typeof plistText !== "string") {
    failures.push(`${label} entitlements file is missing.`);
    return;
  }
  const { entries, unparsedKeys } = parseEntitlements(plistText);
  if (unparsedKeys > 0) failures.push(`${label} entitlements contain non-boolean or unreadable keys.`);
  for (const [key, value] of Object.entries(entries)) {
    if (!allowed.includes(key)) failures.push(`${label} entitlement is not allowed: ${key}`);
    else if (value !== true) failures.push(`${label} entitlement must be true or absent: ${key}`);
  }
  if (entries["com.apple.security.app-sandbox"] !== true) failures.push(`${label} entitlements must enable the App Sandbox.`);
}

/**
 * Source-only checks. Every input is injectable so tests can prove each rule
 * fails closed.
 */
export function masSourceFailures({
  builder = readJson("electron-builder.mas.json"),
  legacyBuilder = readJson("electron-builder.json"),
  entitlements = readText(builder?.mas?.entitlements),
  inheritEntitlements = readText(builder?.mas?.entitlementsInherit),
  readSource = (file) => readText(file),
  activeBrandText = readText(`${CLIENT_DIR}/brand.json`),
  sourceBrands = readSourceBrands(),
} = {}) {
  const failures = [];
  if (!builder) return ["electron-builder.mas.json is missing or unreadable."];

  if (!builder.appId || builder.appId === LEGACY_APP_ID || builder.appId === legacyBuilder?.appId) {
    failures.push("The App Store client needs its own app ID, separate from the direct-download app.");
  }
  if (builder.extraMetadata?.main !== CLIENT_MAIN) {
    failures.push(`The App Store entry point must be ${CLIENT_MAIN}, not the direct-download main.js.`);
  }
  const targets = builder.mac?.target ?? [];
  if (!targets.length || targets.some((t) => (typeof t === "string" ? t : t?.target) !== "mas")) {
    failures.push("The App Store config may only build the mas target (no dmg, zip or pkg).");
  }
  if (builder.extraResources || builder.extraFiles || builder.mas?.extraResources || builder.mas?.extraFiles || builder.mac?.extraResources || builder.mac?.extraFiles) {
    failures.push("The App Store client must not embed extra resources (repository snapshot, Hub runtime, installers).");
  }
  if (builder.publish !== null) {
    failures.push("The App Store client must not publish or self-update; set publish to null.");
  }
  if (builder.mac?.identity === null || builder.mas?.identity === null) {
    failures.push("Signing may not be disabled (identity: null) for the App Store client.");
  }
  if (builder.mas?.provisioningProfile !== `${CLIENT_DIR}/embedded.provisionprofile`) {
    failures.push("The App Store provisioning profile path must be mas-client/embedded.provisionprofile.");
  }

  const files = builder.files ?? [];
  const packaged = [];
  for (const entry of files) {
    if (typeof entry !== "string" || /[*?{}!]/.test(entry)) {
      failures.push(`App Store files must be listed explicitly (no globs or filters): ${JSON.stringify(entry)}`);
      continue;
    }
    if (entry !== "package.json" && !entry.startsWith(`${CLIENT_DIR}/`)) {
      failures.push(`App Store build may only package the client folder: ${entry}`);
      continue;
    }
    packaged.push(entry);
  }
  if (!packaged.includes(CLIENT_MAIN)) failures.push(`App Store files must include ${CLIENT_MAIN}.`);

  for (const file of packaged) {
    if (!/\.(?:cjs|mjs|js|html)$/.test(file)) continue;
    const text = readSource(file);
    if (typeof text !== "string") {
      failures.push(`Packaged client file is missing: ${file}`);
      continue;
    }
    // Comments may describe what the client must never do; check code only.
    const code = file.endsWith(".html") ? text.replace(/<!--[\s\S]*?-->/g, "") : stripJsComments(text);
    for (const [pattern, why] of FORBIDDEN_SOURCE_PATTERNS) {
      if (pattern.test(code)) failures.push(`${file} ${why} (${pattern}).`);
    }
    for (const required of requireSpecifiers(code)) {
      if (required === "electron" || required === "node:path" || required === "node:fs" || required === "node:url" || required.startsWith("./")) continue;
      failures.push(`${file} loads a module the client does not need: ${required}`);
    }
  }

  // White label: one shared client, branded only by the packaged brand file.
  for (const required of [`${CLIENT_DIR}/brand.json`, `${CLIENT_DIR}/brand.cjs`]) {
    if (!packaged.includes(required)) failures.push(`App Store files must include ${required}.`);
  }
  let activeBrand;
  try {
    if (typeof activeBrandText !== "string") throw new Error("missing");
    activeBrand = JSON.parse(activeBrandText);
  } catch { failures.push("mas-client/brand.json is missing or unreadable."); }
  if (activeBrand !== undefined) {
    const result = validateBrand(activeBrand);
    if (!result.ok) for (const reason of result.reasons) failures.push(`Active brand: ${reason}`);
    else if (activeBrand.appId === legacyBuilder?.appId) failures.push("Active brand app ID must differ from the direct-download app.");
    const source = sourceBrands[activeBrand?.id];
    if (!source || JSON.stringify(source) !== JSON.stringify(activeBrand)) {
      failures.push("mas-client/brand.json must be an unchanged copy of a file in brands/ (stage it with mas-build.mjs --brand <id>).");
    }
  }

  checkEntitlements("App Store", entitlements, ALLOWED_ENTITLEMENTS, failures);
  checkEntitlements("App Store inherited", inheritEntitlements, ALLOWED_INHERIT_ENTITLEMENTS, failures);
  return failures;
}

/** Signing inputs required for a real App Store build. Never satisfied in CI. */
export function masSigningFailures({ env = process.env, platform = process.platform, profileExists = fs.existsSync(path.join(here, CLIENT_DIR, "embedded.provisionprofile")) } = {}) {
  const failures = [];
  if (platform !== "darwin") failures.push("App Store builds can only be made on macOS.");
  if (!env.APPLE_TEAM_ID) failures.push("APPLE_TEAM_ID is required (owner's Apple Developer team).");
  if (!/^(?:Apple Distribution|3rd Party Mac Developer Application):/.test(env.CSC_NAME ?? "")) {
    failures.push("CSC_NAME must name an 'Apple Distribution' or '3rd Party Mac Developer Application' certificate.");
  }
  if (!profileExists) failures.push("mas-client/embedded.provisionprofile is missing (download it from the owner's Apple Developer account).");
  if (env.CSC_IDENTITY_AUTO_DISCOVERY === "false") failures.push("CSC_IDENTITY_AUTO_DISCOVERY=false would produce an unsigned build.");
  if (env.GH_TOKEN) failures.push("GH_TOKEN must not be set: App Store builds are uploaded by the owner through Apple, never GitHub.");
  return failures;
}

function stripJsComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

function requireSpecifiers(code) {
  const out = [];
  const re = /\b(?:require\s*\(|import\s*\(|from\s+)\s*["'`]([^"'`]+)["'`]/g;
  let match;
  while ((match = re.exec(code))) out.push(match[1]);
  return out;
}

function readText(relative) {
  if (typeof relative !== "string") return undefined;
  try { return fs.readFileSync(path.join(here, relative), "utf8"); } catch { return undefined; }
}

/** All source brands in brands/, keyed by their id. */
export function readSourceBrands(dir = path.join(here, "brands")) {
  const out = {};
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith(".json")); } catch { return out; }
  for (const name of names) {
    try {
      const brand = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
      if (brand && `${brand.id}.json` === name) out[brand.id] = brand;
    } catch { /* invalid brand files are reported when staged */ }
  }
  return out;
}

function readJson(relative) {
  const text = readText(relative);
  if (text === undefined) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sourceOnly = process.argv.includes("--source");
  const failures = [...masSourceFailures(), ...(sourceOnly ? [] : masSigningFailures())];
  if (failures.length) {
    console.error("BLOCKED — Mac App Store client build is not allowed:");
    for (const failure of failures) console.error(` - ${failure}`);
    process.exit(1);
  }
  console.log(sourceOnly
    ? "PASS: Mac App Store client source checks (client only, minimal sandbox entitlements)."
    : "PASS: Mac App Store client gate (source checks and signing inputs present). Upload remains an owner step.");
}
