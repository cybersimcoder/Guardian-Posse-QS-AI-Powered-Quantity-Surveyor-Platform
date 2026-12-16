import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createStaticConfiguration } from "./build-static-site.mjs";
import {
  MULTI_APP_PROFILE, CUSTOMER_PROFILE, PROFILE_FILES, createCustomerProfileConfiguration,
  verifyDeploymentProfile, readDeploymentProfiles, configurationForProfile,
} from "./deployment-profile.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const selection = profile => ({ schema: "gp.vercel.deployment-profile-selection.v1",
  profile, qualification: "SOURCE_SELECTION_NOT_DEPLOYMENT_APPROVAL", productionReady: false });
function input(profile = MULTI_APP_PROFILE) {
  const multiApp = createStaticConfiguration(), customer = createCustomerProfileConfiguration();
  return { selection: selection(profile), active: structuredClone(profile === MULTI_APP_PROFILE ? multiApp : customer),
    multiApp, customer };
}
function fixture(t, profile = MULTI_APP_PROFILE) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-profile-source-fixture-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const data = input(profile);
  for (const [relative, value] of [
    ["vercel.json", data.active], ["scripts/vercel/deployment-profile.json", data.selection],
    [PROFILE_FILES[MULTI_APP_PROFILE], data.multiApp], [PROFILE_FILES[CUSTOMER_PROFILE], data.customer],
  ]) {
    const dest = path.join(root, relative); fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(value, null, 2) + "\n");
  }
  return root;
}
for (const profile of [MULTI_APP_PROFILE, CUSTOMER_PROFILE]) {
  test(`${profile}: matching explicit selection passes source-only verification`, () => {
    assert.deepEqual(verifyDeploymentProfile(input(profile)), { profile,
      qualification: "SOURCE_ONLY_NOT_VERCEL_VALIDATION", productionReady: false });
  });
  test(`${profile}: reference suites stay independent while the actual root is checked`, t => {
    const root = fixture(t, profile), data = readDeploymentProfiles(root);
    assert.equal(data.profile, profile);
    assert.deepEqual(configurationForProfile(MULTI_APP_PROFILE, root), createStaticConfiguration());
    assert.deepEqual(configurationForProfile(CUSTOMER_PROFILE, root), createCustomerProfileConfiguration());
    const before = fs.readFileSync(path.join(root, "vercel.json"));
    const value = configurationForProfile(CUSTOMER_PROFILE, root);
    value.routes.length = 0;
    assert.deepEqual(fs.readFileSync(path.join(root, "vercel.json")), before);
    assert.equal(readDeploymentProfiles(root).productionReady, false);
  });
  test(`${profile}: changing the root alone is not an implicit profile switch`, () => {
    const data = input(profile);
    data.active = profile === MULTI_APP_PROFILE ? data.customer : data.multiApp;
    assert.throws(() => verifyDeploymentProfile(data), /active configuration.*selection mismatch/);
  });
  test(`${profile}: metadata does not permit a third configuration`, () => {
    const data = input(profile);
    data.active.outputDirectory = ".";
    assert.throws(() => verifyDeploymentProfile(data), /active configuration/);
  });
}
for (const name of [undefined, "", "auto", "production", "../customer-static-v1", "CUSTOMER-STATIC-V1"]) {
  test(`missing/unknown profile cannot be inferred: ${String(name)}`, () => {
    const data = input(); data.selection.profile = name;
    assert.throws(() => verifyDeploymentProfile(data), /unknown deployment profile/);
  });
}
test("missing selection is not replaced by an environment/build-command guess", () => {
  const data = input(); data.selection = null;
  assert.throws(() => verifyDeploymentProfile(data), /explicit profile selection/);
});
for (const change of [
  value => { value.productionReady = true; },
  value => { value.schema = "gp.vercel.deployment-profile-selection.v2"; },
  value => { value.qualification = "APPROVED_TO_DEPLOY"; },
  value => { value.path = "../unreviewed.json"; },
]) {
  test("selection cannot claim readiness, change identity or select a metadata path", () => {
    const data = input(); change(data.selection);
    assert.throws(() => verifyDeploymentProfile(data));
  });
}
for (const profile of [MULTI_APP_PROFILE, CUSTOMER_PROFILE]) {
  for (const which of ["multiApp", "customer"]) {
    test(`${profile}: drift in ${which}, even non-selected, is rejected`, () => {
      const data = input(profile); data[which].routes.shift();
      assert.throws(() => verifyDeploymentProfile(data), /reference mismatch/);
    });
  }
}
test("an unrecognized configuration field is rejected without printing its value", () => {
  const data = input(CUSTOMER_PROFILE);
  data.active.env = { SYNTHETIC_PRIVATE_SETTING: "synthetic-sensitive-detail" };
  assert.throws(() => verifyDeploymentProfile(data), error =>
    error.message.includes("values suppressed") && !error.message.includes("synthetic-sensitive-detail"));
});
test("missing or malformed selection metadata is not silently defaulted", t => {
  const root = fixture(t), p = path.join(root, "scripts/vercel/deployment-profile.json");
  fs.writeFileSync(p, "{");
  assert.throws(() => readDeploymentProfiles(root), /invalid source profile JSON; contents suppressed/);
  fs.unlinkSync(p);
  assert.throws(() => readDeploymentProfiles(root), /ENOENT/);
});
test("linked and hard-linked source metadata are refused", t => {
  const root = fixture(t), p = path.join(root, "scripts/vercel/deployment-profile.json");
  const owned = path.join(root, "owned-only-fixture-copy");
  fs.renameSync(p, owned); fs.symlinkSync(owned, p);
  assert.throws(() => readDeploymentProfiles(root), /linked/);
  fs.unlinkSync(p); fs.linkSync(owned, p);
  assert.throws(() => readDeploymentProfiles(root), /ordinary metadata/);
});
test("oversized metadata is refused before parsing", t => {
  const root = fixture(t);
  fs.writeFileSync(path.join(root, "scripts/vercel/deployment-profile.json"), Buffer.alloc(262145, "a"));
  assert.throws(() => readDeploymentProfiles(root), /bounded ordinary metadata/);
});
test("duplicate selection keys are refused instead of silently accepting the last", t => {
  const root = fixture(t);
  const data = JSON.stringify(selection(MULTI_APP_PROFILE), null, 2)
    .replace('"profile":', '"profile": "customer-static-v1",\n  "profile":') + "\n";
  fs.writeFileSync(path.join(root, "scripts/vercel/deployment-profile.json"), data);
  assert.throws(() => readDeploymentProfiles(root), /duplicate-free canonical JSON/);
});
test("fixture checks never hide drift in the selected root", t => {
  const root = fixture(t, CUSTOMER_PROFILE), data = input(CUSTOMER_PROFILE);
  data.active.routes.length = 0;
  fs.writeFileSync(path.join(root, "vercel.json"), JSON.stringify(data.active));
  assert.throws(() => configurationForProfile(MULTI_APP_PROFILE, root), /active configuration/);
});
test("customer source reference equals the retained unapplied v1 draft", () => {
  const draft = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/deployment/drafts/customer-vercel.v1.json")));
  assert.deepEqual(draft, createCustomerProfileConfiguration());
});

// Literal-path model only: not a Vercel schema validator/router/HTTP server.
function literal(config, pathname, present = new Set()) {
  for (const rule of config.routes) {
    if (rule.handle === "filesystem") {
      if (present.has(pathname)) return { file: pathname };
    } else {
      const pattern = new RegExp(rule.src);
      if (pattern.test(pathname)) return rule.status ? { status: rule.status } :
        { html: pathname.replace(pattern, rule.dest) };
    }
  }
}
test("customer literal model retains its four shell routes, not sibling/fallback pages", () => {
  const customer = configurationForProfile(CUSTOMER_PROFILE);
  for (const pathname of ["/", "/workspace", "/account/email", "/sign-in"]) {
    assert.deepEqual(literal(customer, pathname), { html: "/index.html" });
  }
  for (const pathname of ["/guardian-crm", "/guardianposse-grid", "/unknown", "/workspace/"]) {
    assert.deepEqual(literal(customer, pathname), { status: 404 });
  }
});
test("customer literal model keeps API/private denials ahead of existing files", () => {
  const customer = configurationForProfile(CUSTOMER_PROFILE);
  for (const pathname of ["/api", "/api/customer/projects", "/api-server/jobs", "/api/%2e"]) {
    assert.deepEqual(literal(customer, pathname, new Set([pathname])), { status: 503 });
  }
  for (const pathname of ["/inventory.json", "/nested/build-manifest.json", "/.env",
    "/scripts/vercel/deployment-profile.json", "/../index.html", "/%2e%2e/src", "/bad\\path"]) {
    assert.deepEqual(literal(customer, pathname, new Set([pathname])), { status: 404 });
  }
});
test("customer literal model serves real assets, not HTML for absent resources", () => {
  const customer = configurationForProfile(CUSTOMER_PROFILE);
  for (const pathname of ["/assets/example.js", "/assets/example.css", "/index.html"]) {
    assert.deepEqual(literal(customer, pathname, new Set([pathname])), { file: pathname });
    assert.deepEqual(literal(customer, pathname), { status: 404 });
  }
});
test("repository selection is checked, but tests do not require one global profile", () => {
  const actual = readDeploymentProfiles();
  assert.ok([MULTI_APP_PROFILE, CUSTOMER_PROFILE].includes(actual.profile));
  assert.equal(actual.productionReady, false);
});
test("CI source qualification includes both profile suites without replacing existing stages", () => {
  const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/qs-source-sync.yml"), "utf8");
  const profileStep = workflow.indexOf("name: Deployment profile source contracts");
  const inventoryStep = workflow.indexOf("name: Source inventory and export policy");
  assert.ok(profileStep > 0 && inventoryStep > profileStep);
  for (const file of ["deployment-profile", "topology", "governor-profile", "build-static-site", "customer-publication"]) {
    assert.ok(workflow.includes(`scripts/vercel/${file}.test.mjs`));
  }
  assert.ok(workflow.includes("run: pnpm run build:sovereign-source"));
});
