"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

/** Owner enrollment is explicit; an existing pin must never degrade to guest. */
function createOwnerWindowLoader(options) {
  // Append within the commissioned UI base. Preserve origin-bound owner proof;
  // navigation to Jacob grants no role or connection authority.
  const entryURL = options.entryPath === "jacob"
    ? new URL("jacob", options.appURL.replace(/\/?$/, "/")).href
    : options.appURL;
  const platform = options.platform || process.platform;
  const pinExists = options.pinExists || (() =>
    fs.existsSync(path.join(os.homedir(), ".guardian-posse", "hub-owner", "owner-pin.json")));
  const issueURL = options.issueURL || (async () => {
    const module = await import(pathToFileURL(
      path.join(options.repoRoot, "scripts/offline/mac-owner-access.mjs")).href);
    // Use the same local API prefix as the page, preserving the existing gateway.
    return module.nativeOwnerBrowserURL(new URL("/api", options.appURL).href, entryURL);
  });
  return function load(window) {
    if (platform !== "darwin" || !pinExists()) return window.loadURL(entryURL);
    return Promise.resolve().then(issueURL).then(url => {
      if (!window.isDestroyed()) return window.loadURL(url);
    }).catch(() => {
      // Do not log the exception/URL, or issue a guest load after refusal.
      if (!window.isDestroyed()) return window.loadFile(path.join(__dirname, "owner-access-error.html"));
    });
  };
}
module.exports = { createOwnerWindowLoader };
