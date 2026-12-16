// Source-only verification. No environment selection, builds or file writes.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { createStaticConfiguration } from "./build-static-site.mjs";
import { CUSTOMER_POLICY, noLinkedCustomerAncestors } from "./customer-publication.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const MULTI_APP_PROFILE = "multi-app-static-v1";
export const CUSTOMER_PROFILE = "customer-static-v1";
const NAMES = Object.freeze([MULTI_APP_PROFILE, CUSTOMER_PROFILE]);
export const PROFILE_FILES = Object.freeze({
  [MULTI_APP_PROFILE]: "scripts/vercel/profiles/multi-app-static.v1.json",
  [CUSTOMER_PROFILE]: "scripts/vercel/profiles/customer-static.v1.json",
});

/** Independent expected customer definition; no API activation/qualification. */
export function createCustomerProfileConfiguration() {
  return {
    $schema: "https://openapi.vercel.sh/vercel.json", framework: null,
    installCommand: "pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true",
    buildCommand: "node scripts/vercel/build-customer-release.mjs --build",
    outputDirectory: `${CUSTOMER_POLICY.outputContainer}/${CUSTOMER_POLICY.publicDirectory}`,
    routes: [
      { src: "^/(?:api|api-server)(?:/.*)?$", status: 503 },
      { src: "^/(?:\\.git|\\.vercel|src|scripts|lib|formal|node_modules|artifacts|docs|dist|customer-release|staging|downloads|field-toolkit|packets|testbed|oscal|bridge|maintenance)(?:/.*)?$", status: 404 },
      { src: "^/(?:.*/)?(?:\\.env[^/]*|build-manifest\\.json|inventory\\.json|source-manifest\\.json|package\\.json|pnpm-lock\\.yaml|vercel(?:\\.[^/]*)?\\.json)(?:/.*)?$", status: 404 },
      { src: "^/.*(?:%2[eEfF]|%5[cC]|%25|%00|\\\\).*$", status: 404 },
      { src: "^/(?:.*/)?\\.{1,2}(?:/.*)?$", status: 404 },
      { handle: "filesystem" },
      { src: "^/assets(?:/.*)?$", status: 404 },
      { src: "^/.*\\.[^/]+$", status: 404 },
      { src: "^/$", dest: "/index.html" },
      { src: "^/(?:workspace|account/email|sign-in)$", dest: "/index.html" },
      { src: "^/.*$", status: 404 },
    ],
  };
}
function same(actual, expected, message) {
  // Never dump unexpected configuration contents or credential-shaped fields.
  assert.ok(isDeepStrictEqual(actual, expected), `${message}; values suppressed`);
}
export function verifyDeploymentProfile({ selection, active, multiApp, customer }) {
  assert.ok(selection && typeof selection === "object" && !Array.isArray(selection),
    "explicit profile selection required");
  same(Object.keys(selection).sort(), ["productionReady", "profile", "qualification", "schema"],
    "profile selection keys mismatch");
  assert.ok(selection.schema === "gp.vercel.deployment-profile-selection.v1" &&
    selection.qualification === "SOURCE_SELECTION_NOT_DEPLOYMENT_APPROVAL" &&
    selection.productionReady === false, "source-only selection identity required");
  assert.ok(NAMES.includes(selection.profile), "unknown deployment profile");
  // Both references remain checked, even when only one is selected.
  same(multiApp, createStaticConfiguration(), "multi-app reference mismatch");
  same(customer, createCustomerProfileConfiguration(), "customer reference mismatch");
  same(active, selection.profile === MULTI_APP_PROFILE ? multiApp : customer,
    "active configuration and explicit selection mismatch");
  return { profile: selection.profile, qualification: "SOURCE_ONLY_NOT_VERCEL_VALIDATION",
    productionReady: false };
}
function readJson(root, relative) {
  const location = path.join(root, relative);
  noLinkedCustomerAncestors(location);
  const fd = fs.openSync(location, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const st = fs.fstatSync(fd);
    assert.ok(st.isFile() && st.nlink === 1 && st.size <= 262144, "bounded ordinary metadata required");
    const bytes = Buffer.alloc(st.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
      assert.ok(count > 0, "source metadata changed during read");
      offset += count;
    }
    assert.ok(fs.readSync(fd, Buffer.alloc(1), 0, 1, null) === 0, "source metadata grew during read");
    const after = fs.fstatSync(fd);
    assert.ok(after.size === st.size && after.mtimeMs === st.mtimeMs, "source metadata changed during read");
    let parsed;
    try { parsed = JSON.parse(bytes.toString("utf8")); }
    catch { throw new Error("invalid source profile JSON; contents suppressed"); }
    if (relative === "scripts/vercel/deployment-profile.json") {
      // A canonical marker also refuses duplicate keys which JSON.parse would
      // otherwise silently collapse. References retain their existing format.
      same(bytes.toString("utf8"), JSON.stringify(parsed, null, 2) + "\n",
        "selection requires duplicate-free canonical JSON");
    }
    return parsed;
  } finally { fs.closeSync(fd); }
}
export function readDeploymentProfiles(root = ROOT) {
  const data = {
    selection: readJson(root, "scripts/vercel/deployment-profile.json"),
    active: readJson(root, "vercel.json"),
    multiApp: readJson(root, PROFILE_FILES[MULTI_APP_PROFILE]),
    customer: readJson(root, PROFILE_FILES[CUSTOMER_PROFILE]),
  };
  return { ...data, ...verifyDeploymentProfile(data) };
}
export function configurationForProfile(profile, root = ROOT) {
  assert.ok(NAMES.includes(profile), "unknown requested source profile");
  const data = readDeploymentProfiles(root);
  // Validate the actual root selection first. Non-selected regression suites
  // inspect their independent frozen reference, never pretend it is active.
  return structuredClone(profile === data.profile ? data.active :
    profile === MULTI_APP_PROFILE ? data.multiApp : data.customer);
}
