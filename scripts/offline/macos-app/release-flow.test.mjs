// White-label brand, App Store build staging, and guided release flow tests.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { masSourceFailures, readSourceBrands } from "./mas-gate.mjs";
import { stageBrand, builderArgs, brandArg } from "./mas-build.mjs";
import { flowSteps, flowNotes, STATUS } from "./release-flow.mjs";

const require = createRequire(import.meta.url);
const { validateBrand } = require("./mas-client/brand.cjs");
const here = path.dirname(fileURLToPath(import.meta.url));
const gp = JSON.parse(fs.readFileSync(path.join(here, "brands/guardian-posse.json"), "utf8"));

test("every source brand is valid and the packaged brand is one of them", () => {
  const brands = readSourceBrands();
  assert.ok(brands["guardian-posse"]);
  for (const brand of Object.values(brands)) assert.deepEqual(validateBrand(brand).reasons, undefined, brand.id);
  const active = JSON.parse(fs.readFileSync(path.join(here, "mas-client/brand.json"), "utf8"));
  assert.deepEqual(active, brands[active.id]);
});

test("brand validation rejects unsafe or unusable values", () => {
  const bad = (patch) => validateBrand({ ...gp, ...patch });
  assert.equal(bad({ hostedUrl: "http://example.com/" }).ok, false);
  assert.equal(bad({ hostedUrl: "https://user:pw@example.com/" }).ok, false);
  assert.equal(bad({ appId: "works.kojie.guardian-posse-offline" }).ok, false);
  assert.equal(bad({ appId: "nodots" }).ok, false);
  assert.equal(bad({ productName: "x".repeat(31) }).ok, false);
  assert.equal(bad({ companyName: "<script>" }).ok, false);
  assert.equal(bad({ accentColor: "red" }).ok, false);
  assert.equal(bad({ extra: "field" }).ok, false);
  assert.equal(bad({}).ok, true);
});

test("sign-in origins are optional, exact https origins only", () => {
  const check = (signInOrigins) => validateBrand({ ...gp, signInOrigins });
  assert.equal(validateBrand({ ...gp, signInOrigins: undefined }).ok, true);
  assert.deepEqual(validateBrand(Object.fromEntries(Object.entries(gp).filter(([k]) => k !== "signInOrigins"))).brand.signInOrigins, []);
  assert.equal(check([]).ok, true);
  assert.equal(check(["https://accounts.google.com"]).ok, true);
  for (const bad of [
    "https://accounts.google.com",          // not a list
    ["http://accounts.google.com"],         // not https
    ["https://accounts.google.com/"],       // trailing slash / path
    ["https://accounts.google.com/o/oauth2"],
    ["https://*.google.com"],               // wildcard
    ["https://accounts.google.com:8443"],   // port
    ["https://user@accounts.google.com"],   // credentials
    ["https://localhost"],                  // not a public domain
    ["https://10.0.0.5"],
    ["https://guardianposse.com"],          // the hosted origin itself
    ["https://a.example", "https://a.example"],
    ["https://a.example", "https://b.example", "https://c.example", "https://d.example", "https://e.example", "https://f.example"],
    [42],
  ]) assert.equal(check(bad).ok, false, JSON.stringify(bad));
  assert.match(check(["javascript:alert(1)"]).reasons.join("\n"), /signInOrigins/);
  assert.ok(Object.isFrozen(check(["https://accounts.google.com"]).brand.signInOrigins));
});

test("the gate blocks a hand-edited brand, an invalid brand and a missing brand file", () => {
  const edited = { ...gp, hostedUrl: "https://other.example/" };
  assert.match(masSourceFailures({ activeBrandText: JSON.stringify(edited) }).join("\n"), /unchanged copy of a file in brands/);
  assert.match(masSourceFailures({ activeBrandText: JSON.stringify({ ...gp, accentColor: "x" }) }).join("\n"), /Active brand: accentColor/);
  assert.match(masSourceFailures({ activeBrandText: null }).join("\n"), /brand\.json is missing/);
  assert.deepEqual(masSourceFailures({ activeBrandText: JSON.stringify(gp), sourceBrands: { [gp.id]: gp } }), []);
});

test("staging copies a brand exactly and refuses mismatched or invalid files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brand-stage-"));
  try {
    fs.mkdirSync(path.join(dir, "brands"));
    fs.mkdirSync(path.join(dir, "mas-client"));
    const acme = { ...gp, id: "acme", productName: "Acme Command", companyName: "Acme", appId: "com.acme.command-client", hostedUrl: "https://acme.example/" };
    fs.writeFileSync(path.join(dir, "brands/acme.json"), JSON.stringify(acme));
    assert.equal(stageBrand("acme", { dir }).productName, "Acme Command");
    assert.equal(fs.readFileSync(path.join(dir, "mas-client/brand.json"), "utf8"), JSON.stringify(acme));
    fs.writeFileSync(path.join(dir, "brands/wrong.json"), JSON.stringify(acme));
    assert.throws(() => stageBrand("wrong", { dir }), /must match/);
    fs.writeFileSync(path.join(dir, "brands/broken.json"), JSON.stringify({ ...acme, id: "broken", hostedUrl: "http://x/" }));
    assert.throws(() => stageBrand("broken", { dir }), /hostedUrl/);
    assert.throws(() => stageBrand("missing", { dir }), /No brand file/);
    assert.deepEqual(builderArgs(acme).filter((a) => a.startsWith("-c.")), ["-c.appId=com.acme.command-client", "-c.productName=Acme Command"]);
    assert.throws(() => brandArg(["node", "x", "--brand", "../etc"]), /--brand/);
    assert.equal(brandArg(["node", "x"]), "guardian-posse");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const ok = { ok: true, brand: gp };
const allGood = { sourceFailures: [], brand: ok, testsPassed: true, signingFailures: [], platform: "darwin", packagePath: null };

test("the flow never marks an Apple step as done", () => {
  for (const input of [allGood, { ...allGood, packagePath: "dist/macos-app-store/x.pkg" }]) {
    const steps = flowSteps(input);
    const apple = steps.filter((s) => /TestFlight|App Review/.test(s.title));
    assert.equal(apple.length, 3);
    for (const step of apple) assert.equal(step.status, STATUS.OWNER);
  }
});

test("the flow stops at the first real problem and says what to do next", () => {
  const blockedSource = flowSteps({ ...allGood, sourceFailures: ["bad entitlement"] });
  assert.equal(blockedSource[0].status, STATUS.BLOCKED);
  assert.match(blockedSource[4].next, /Finish the steps above/);

  const linux = flowSteps({ ...allGood, platform: "linux", signingFailures: ["App Store builds can only be made on macOS."] });
  assert.equal(linux[3].status, STATUS.WAITING);
  assert.match(linux[3].next, /owner's Mac/);

  const ready = flowSteps(allGood);
  assert.equal(ready[4].status, STATUS.WAITING);
  assert.match(ready[4].next, /mas-build\.mjs --brand guardian-posse/);

  const skipped = flowSteps({ ...allGood, testsPassed: null });
  assert.equal(skipped[2].status, STATUS.WAITING);
  assert.match(flowSteps({ ...allGood, brand: { ok: false, error: "bad" } })[1].status, /BLOCKED/);
});

test("white-label brands are told to submit from the customer's own Apple account", () => {
  assert.equal(flowNotes(ok).some((n) => /4\.2\.6/.test(n)), false);
  const acme = { ok: true, brand: { ...gp, id: "acme", companyName: "Acme", productName: "Acme Command" } };
  assert.ok(flowNotes(acme).some((n) => /4\.2\.6/.test(n) && /Acme's account/.test(n)));
});
