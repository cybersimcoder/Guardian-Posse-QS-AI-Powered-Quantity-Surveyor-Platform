#!/usr/bin/env node
/** Read-only presence audit. Never opens key material, databases or network APIs. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function preflight({ root = fileURLToPath(new URL("../../", import.meta.url)),
  home = os.homedir(), env = process.env, platform = process.platform, arch = process.arch,
  probe = file => fs.lstatSync(file), disk = folder => fs.statfsSync(folder) } = {}) {
  const status = file => {
    try { const st = probe(file); return st.isSymbolicLink() ? "UNVERIFIED" : "PRESENT"; }
    catch (e) { return e.code === "ENOENT" ? "MISSING" : "INACCESSIBLE"; }
  };
  // Inspect property presence only, not secret values (including empty values).
  const names = ["DATABASE_URL", "SESSION_SECRET", "API_KEY_ENCRYPTION_KEY", "PLATFORM_ENCRYPTION_KEY",
    "DEFAULT_OBJECT_STORAGE_BUCKET_ID", "PUBLIC_OBJECT_SEARCH_PATHS", "PRIVATE_OBJECT_DIR",
    "APPLE_TEAM_ID", "CSC_NAME", "APPLE_ID", "APPLE_APP_SPECIFIC_PASSWORD",
    "AZURE_CLIENT_ID", "AZURE_TENANT_ID", "AZURE_SUBSCRIPTION_ID",
    "JACOB_AZURE_ENDPOINT", "JACOB_AZURE_ACCOUNT", "JACOB_AZURE_PROFILE", "JACOB_PUBLISHER_NAME"];
  const configuration = Object.fromEntries(names.map(k => [k, Object.hasOwn(env, k) ? "PRESENT" : "MISSING"]));
  const resources = Object.fromEntries([
    "artifacts/guardian-qs/dist/public/jacob-desktop-build.json",
    "artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/bin/nucleus-field.js",
    "isolated-governance-monitor/hub-governance-monitor.mjs",
    "scripts/offline/install-spiderclaw.sh", "desktop/jacob-native-agent/payload.json",
  ].map(p => [p, status(path.join(root, p))]));
  let freeBytes = null;
  try { const d = disk(root); freeBytes = Number(d.bavail) * Number(d.bsize); } catch { /* reported below */ }
  return {
    schema: "gp.jacob.desktop-preflight.v1", desktopVersion: "1.1.0",
    scope: "this-process-and-selected-folders-only", host: { platform, arch },
    disk: { status: freeBytes === null ? "INACCESSIBLE" : "PRESENT", freeBytes,
      targetComputerCapacity: "UNVERIFIED" },
    configuration, resources,
    retainedIdentity: {
      agentConfiguration: status(path.join(home, ".lsoa/config.env")),
      agentState: status(path.join(home, ".lsoa/state.json")),
      localSealKey: status(path.join(home, ".lsoa/local-seal.key")),
      hubOwnerPin: status(path.join(home, ".guardian-posse/hub-owner/owner-pin.json")),
      keyEqualityWithOriginal: "UNVERIFIED", liveHubConnection: "UNVERIFIED",
    },
    externalStores: { githubSigningSecrets: "UNVERIFIED", azureIdentityAndSignerRole: "UNVERIFIED",
      macKeychainIdentity: "UNVERIFIED", databaseContentsAndRecovery: "UNVERIFIED",
      cloudObjectOwnershipAndAccess: "UNVERIFIED" },
    permissionModel: platform === "win32" ? "WINDOWS_ACL_REQUIRES_TARGET_CHECK" : "TARGET_CHECK_REQUIRED",
    releaseReady: false, signing: "NOT_PERFORMED", nativeAcceptance: "NOT_VERIFIED",
    notes: [
      "Presence is not validity, matching key custody, access, or runtime qualification.",
      "Missing cloud object storage affects those features; never provision a replacement or fall back silently.",
      "Existing local identities are observations only; no owner enrollment or credential copying occurred.",
    ],
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length > 2) throw Error("No arguments accepted; use the exported audit for an explicitly selected folder");
  console.log(JSON.stringify(preflight(), null, 2));
}
