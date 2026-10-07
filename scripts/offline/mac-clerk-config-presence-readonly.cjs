"use strict";
const os = require("node:os"), path = require("node:path");
const protectedConfig = require("./mac-protected-hub-config-target-readonly.cjs");
const SETTINGS = Object.freeze(["CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY",
  "VITE_CLERK_PUBLISHABLE_KEY", "CLERK_PROXY_URL", "VITE_CLERK_PROXY_URL"]);
const SCHEMA = "gp.mac-hub.clerk-config-presence.v1";
function stop(code) { throw Object.assign(new Error(code), { code }); }
function closingQuote(value, quote, from = 0) {
  for (let i = from; i < value.length; i++) {
    if (value[i] === "\\") { i++; continue; }
    if (value[i] === quote) return i;
  }
  return -1;
}
function literalNonempty(raw) {
  let value = raw.trim();
  if (value.startsWith("'") || value.startsWith('"')) {
    const end = closingQuote(value, value[0], 1);
    if (end < 0 || !/^\s*(?:#.*)?$/.test(value.slice(end + 1)))
      stop("CLERK_SETTING_LITERAL_REVIEW_REQUIRED");
    value = value.slice(1, end);
  } else {
    value = value.split("#", 1)[0].trim();
    if (/[\s'"]/.test(value)) stop("CLERK_SETTING_LITERAL_REVIEW_REQUIRED");
  }
  // No expansion, evaluation, key validation, hashing or credential use.
  if (/[$`\\\0]/.test(value)) stop("CLERK_SETTING_LITERAL_REVIEW_REQUIRED");
  return value.length > 0;
}
function presence(text) {
  const flags = Object.fromEntries(SETTINGS.map(name => [name, { defined: false, nonempty: false }]));
  let multilineQuote = null;
  for (const line of text.split(/\r?\n/)) {
    if (multilineQuote) {
      if (closingQuote(line, multilineQuote) >= 0) multilineQuote = null;
      continue;
    }
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) {
      if (/^\s*(?:export\s+)?(?:CLERK_SECRET_KEY|CLERK_PUBLISHABLE_KEY|VITE_CLERK_PUBLISHABLE_KEY|CLERK_PROXY_URL|VITE_CLERK_PROXY_URL)\b/.test(line))
        stop("CLERK_SETTING_LITERAL_REVIEW_REQUIRED");
      continue;
    }
    const name = match[1], raw = match[2].trim();
    if (!SETTINGS.includes(name)) {
      // Ignore setting-like text inside another setting's multiline value.
      if (/^['"`]/.test(raw) && closingQuote(raw, raw[0], 1) < 0) multilineQuote = raw[0];
      continue;
    }
    if (flags[name].defined) stop("CLERK_SETTING_DUPLICATED");
    flags[name] = { defined: true, nonempty: literalNonempty(raw) };
  }
  if (multilineQuote) stop("CONFIGURATION_SYNTAX_REQUIRES_REVIEW");
  return flags;
}
function bounds(state) {
  return { credentialFileReadAttempted: state.configReadAttempted === true,
    credentialFilesRead: state.configRead === true, credentialValuesReturned: false,
    credentialHashesReturned: false, credentialsUsed: false, configurationEvaluated: false,
    processEnvironmentDumped: false, childProcessesExecuted: false,
    databaseQueried: false, databaseWrites: false, networkCalls: false,
    configFilesWritten: false, servicesRestarted: false, accountsCreated: false,
    telemetryCaptured: false, loadedRuntimeBinding: "NOT_VERIFIED",
    clerkTenantBinding: "NOT_VERIFIED", offlineLogin: "NOT_VERIFIED", pcmAcceptance: "NOT_VERIFIED" };
}
async function collect(deps = {}) {
  const state = { configRead: false, configReadAttempted: false };
  try {
    const uid = deps.uid ?? process.getuid?.();
    if ((deps.platform ?? process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0)
      stop("NATIVE_MAC_NONROOT_REQUIRED");
    const home = deps.home ?? os.userInfo().homedir;
    if (!deps.home && path.resolve(os.homedir()) !== path.resolve(home))
      stop("PROTECTED_HUB_HOME_IDENTITY_MISMATCH");
    const settings = protectedConfig.readProtectedConfiguration({
      io: deps.fs, uid, home, state
    }, presence);
    return { schema: SCHEMA, status: "CLERK_CONFIG_PRESENCE_OBSERVED",
      scope: "PROTECTED_HUB_ENV_FILE_SELECTED_CLERK_SETTINGS_ONLY",
      observation: "LITERAL_FILE_DEFINITIONS_NOT_EFFECTIVE_PROCESS_CONFIGURATION",
      settings, protectedConfigBytesUnchanged: true, ...bounds(state) };
  } catch (error) {
    error.configRead = state.configRead; error.configReadAttempted = state.configReadAttempted;
    throw error;
  }
}
function failure(error) {
  const own = new Set(["CLERK_SETTING_LITERAL_REVIEW_REQUIRED", "CLERK_SETTING_DUPLICATED",
    "CONFIGURATION_SYNTAX_REQUIRES_REVIEW"]);
  return { schema: SCHEMA, status: "STOPPED",
    reason: own.has(error?.code) ? error.code : protectedConfig.failure(error).reason,
    ...bounds(error || {}) };
}
module.exports = { SETTINGS, presence, collect, failure };
