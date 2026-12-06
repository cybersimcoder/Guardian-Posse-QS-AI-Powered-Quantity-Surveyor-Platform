"use strict";
/**
 * Mac App Store client — connection choice and storage.
 *
 * The App Store build is a sandboxed CLIENT. It never installs or starts Hub
 * services. It only opens a command center that the customer already runs:
 *   - "local":  a Guardian Posse Hub the customer operates (loopback or LAN)
 *   - "hosted": the Guardian Posse hosted service
 *
 * Nothing connects until the user has reviewed the exact address and
 * confirmed it. The confirmed choice is stored as one small JSON file inside
 * the app's own sandbox container (Electron's userData directory); this module
 * never receives any other path.
 *
 * Pure Node (no Electron) so it can be tested directly.
 */
const fs = require("node:fs");
const path = require("node:path");
const { activeBrand } = require("./brand.cjs");

/** Hosted command center from the active white-label brand. Confirm it before each App Store submission. */
const HOSTED_URL = activeBrand().hostedUrl;
const CONNECTION_FILE = "connection.json";
const SCHEMA_VERSION = 1;

function isPrivateIPv4(host) {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return false;
  const [a, b] = parts;
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** Hosts where an unencrypted http:// Hub address is acceptable (same machine or private LAN). */
function isLocalNetworkHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "::1" || host.endsWith(".local") || isPrivateIPv4(host);
}

/**
 * Validate a user-typed Hub address. Returns { ok: true, url } with a
 * normalized URL (trailing slash, no query/fragment) or { ok: false, reason }
 * in plain English.
 */
function normalizeHubUrl(input) {
  const text = String(input ?? "").trim();
  if (!text) return { ok: false, reason: "Enter the address of your Hub, for example http://localhost:5173." };
  let url;
  try { url = new URL(text); } catch { return { ok: false, reason: "That is not a complete web address. Include http:// or https://." }; }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, reason: "Only http:// or https:// addresses can be opened." };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "Do not put a user name or password in the address. Sign in inside the Hub instead." };
  }
  if (url.protocol === "http:" && !isLocalNetworkHost(url.hostname)) {
    return { ok: false, reason: "An unencrypted http:// address is only allowed for this Mac or a private local network. Use https:// for anything else." };
  }
  url.search = "";
  url.hash = "";
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return { ok: true, url: url.toString() };
}

/** Resolve a choice from the first-run screen into the exact address that would be opened. */
function resolveChoice(choice) {
  if (!choice || typeof choice !== "object") return { ok: false, reason: "Choose a local Hub or the hosted service." };
  if (choice.kind === "hosted") return { ok: true, kind: "hosted", url: HOSTED_URL };
  if (choice.kind === "local") {
    const result = normalizeHubUrl(choice.url);
    return result.ok ? { ok: true, kind: "local", url: result.url } : result;
  }
  return { ok: false, reason: "Choose a local Hub or the hosted service." };
}

/**
 * Read the confirmed connection. Anything missing, unreadable, unconfirmed or
 * no longer valid returns null, which sends the user back to the first-run
 * choice instead of guessing an address.
 */
function loadConfirmedConnection(containerDir) {
  let raw;
  try { raw = fs.readFileSync(path.join(containerDir, CONNECTION_FILE), "utf8"); } catch { return null; }
  let saved;
  try { saved = JSON.parse(raw); } catch { return null; }
  if (!saved || saved.version !== SCHEMA_VERSION || saved.confirmed !== true || typeof saved.confirmedAt !== "string") return null;
  const resolved = resolveChoice({ kind: saved.kind, url: saved.url });
  if (!resolved.ok || resolved.url !== saved.url) return null;
  return { kind: resolved.kind, url: resolved.url, confirmedAt: saved.confirmedAt };
}

/** Save a connection only after explicit user confirmation. */
function saveConfirmedConnection(containerDir, choice, { confirmed, now = () => new Date() } = {}) {
  if (confirmed !== true) return { ok: false, reason: "The connection was not confirmed, so nothing was saved." };
  const resolved = resolveChoice(choice);
  if (!resolved.ok) return resolved;
  const record = { version: SCHEMA_VERSION, kind: resolved.kind, url: resolved.url, confirmed: true, confirmedAt: now().toISOString() };
  fs.mkdirSync(containerDir, { recursive: true });
  const target = path.join(containerDir, CONNECTION_FILE);
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, target);
  return { ok: true, kind: record.kind, url: record.url, confirmedAt: record.confirmedAt };
}

/** Forget the saved choice so the next launch asks again. */
function forgetConnection(containerDir) {
  try { fs.rmSync(path.join(containerDir, CONNECTION_FILE), { force: true }); } catch { /* already gone */ }
}

/**
 * True when a navigation target stays on the confirmed site (same scheme, host
 * and port). Anything else opens in the user's own browser instead.
 */
function isSameCommandCenter(confirmedUrl, targetUrl) {
  try {
    return new URL(targetUrl).origin === new URL(confirmedUrl).origin;
  } catch {
    return false;
  }
}

module.exports = {
  HOSTED_URL,
  CONNECTION_FILE,
  normalizeHubUrl,
  resolveChoice,
  loadConfirmedConnection,
  saveConfirmedConnection,
  forgetConnection,
  isSameCommandCenter,
};
