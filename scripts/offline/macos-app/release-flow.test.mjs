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
import { brandProvenance, checkBrandProvenance, provenanceArgs, sha256Hex, PROVENANCE, RECORD_KIND } from "./brand-provenance.mjs";
import { provenanceLine } from "./mas-build.mjs";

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
const matched = { state: PROVENANCE.MATCHED, detail: "matches export audit entry 77" };
const allGood = { sourceFailures: [], brand: ok, testsPassed: true, signingFailures: [], platform: "darwin", packagePath: null, provenance: matched };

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
  assert.match(blockedSource[5].next, /Finish the steps above/);

  const linux = flowSteps({ ...allGood, platform: "linux", signingFailures: ["App Store builds can only be made on macOS."] });
  assert.equal(linux[4].status, STATUS.WAITING);
  assert.match(linux[4].next, /owner's Mac/);

  const ready = flowSteps(allGood);
  assert.equal(ready[5].status, STATUS.WAITING);
  assert.match(ready[5].next, /mas-build\.mjs --brand guardian-posse/);

  const skipped = flowSteps({ ...allGood, testsPassed: null });
  assert.equal(skipped[3].status, STATUS.WAITING);
  assert.match(flowSteps({ ...allGood, brand: { ok: false, error: "bad" } })[1].status, /BLOCKED/);
});

test("white-label brands are told to submit from the customer's own Apple account", () => {
  assert.equal(flowNotes(ok).some((n) => /4\.2\.6/.test(n)), false);
  const acme = { ok: true, brand: { ...gp, id: "acme", companyName: "Acme", productName: "Acme Command" } };
  assert.ok(flowNotes(acme).some((n) => /4\.2\.6/.test(n) && /Acme's account/.test(n)));
});

test("the flow shows whether the brand file matches a WhiteLabel export and never accepts an unmatched file as approved", () => {
  const title = "Brand file matches a WhiteLabel export";
  const step = (provenance) => flowSteps({ ...allGood, provenance }).find((s) => s.title === title);
  assert.equal(step(matched).status, STATUS.PASS);

  const unmatched = step({ state: PROVENANCE.UNMATCHED, detail: "NOT confirmed as an export from an approved workspace" });
  assert.equal(unmatched.status, STATUS.UNMATCHED);
  assert.equal(STATUS.UNMATCHED, "NOT MATCHED");
  assert.match(unmatched.next, /--export-record/);
  // Labelled, not blocking: provenance checking is optional, so the build step can still be reached.
  const unmatchedSteps = flowSteps({ ...allGood, provenance: { state: PROVENANCE.UNMATCHED, detail: "x" } });
  assert.match(unmatchedSteps.find((s) => s.title === "App Store package built").next, /mas-build\.mjs/);

  for (const state of [PROVENANCE.EDITED, PROVENANCE.INVALID_RECORD]) {
    const blocked = flowSteps({ ...allGood, provenance: { state, detail: "x" } });
    assert.equal(blocked.find((s) => s.title === title).status, STATUS.BLOCKED);
    assert.match(blocked.find((s) => s.title === "App Store package built").next, /Finish the steps above/);
    for (const apple of blocked.filter((s) => /TestFlight|App Review/.test(s.title))) assert.equal(apple.status, STATUS.OWNER);
  }
  assert.equal(flowSteps({ ...allGood, brand: { ok: false, error: "bad" }, provenance: null }).find((s) => s.title === title).status, STATUS.WAITING);
  assert.ok(flowNotes(ok).some((n) => /not Apple TestFlight or App Review acceptance/.test(n)));
});

test("provenance matches exact export bytes and flags edited, mismatched or missing records", () => {
  const text = `${JSON.stringify(gp, null, 2)}\n`;
  const record = { kind: RECORD_KIND, workspace: gp.id, fileName: `${gp.id}.json`, brandSha256: sha256Hex(text), auditEntryId: 77, exportedAt: "2026-12-06T00:00:00Z", appleAcceptance: false };
  const check = (patch) => checkBrandProvenance({ id: gp.id, brandBytes: Buffer.from(text), ...patch });

  const good = check({ record });
  assert.equal(good.state, PROVENANCE.MATCHED);
  assert.match(good.detail, /audit entry 77/);
  assert.match(good.detail, /not Apple acceptance/);
  assert.equal(check({ expectedSha256: sha256Hex(text) }).state, PROVENANCE.MATCHED);

  const none = check({});
  assert.equal(none.state, PROVENANCE.UNMATCHED);
  assert.match(none.detail, /NOT confirmed/);

  // One changed byte (even whitespace) is an edit.
  assert.equal(checkBrandProvenance({ id: gp.id, brandBytes: Buffer.from(text.replace("\n}", "}")), record }).state, PROVENANCE.EDITED);
  assert.equal(check({ record, expectedSha256: "0".repeat(64) }).state, PROVENANCE.EDITED);
  assert.equal(check({ expectedSha256: "0".repeat(64) }).state, PROVENANCE.EDITED);

  assert.equal(check({ record: { ...record, workspace: "other" } }).state, PROVENANCE.INVALID_RECORD);
  assert.equal(check({ record: { ...record, fileName: "other.json" } }).state, PROVENANCE.INVALID_RECORD);
  assert.equal(check({ record: { ...record, kind: "something-else" } }).state, PROVENANCE.INVALID_RECORD);
  assert.equal(check({ record: { ...record, appleAcceptance: true } }).state, PROVENANCE.INVALID_RECORD);
  assert.equal(check({ record: [] }).state, PROVENANCE.INVALID_RECORD);
  assert.equal(check({ recordError: "Unexpected token", recordSource: "brand-exports/x.json" }).state, PROVENANCE.INVALID_RECORD);

  assert.match(provenanceLine(none), /NOT MATCHED TO A WHITELABEL EXPORT/);
  assert.match(provenanceLine(good), /MATCHES WHITELABEL EXPORT/);
  assert.deepEqual(provenanceArgs(["node", "x"]), { recordPath: undefined, expectedSha256: undefined });
  assert.throws(() => provenanceArgs(["node", "x", "--export-sha256", "abc"]), /64-character/);
  assert.throws(() => provenanceArgs(["node", "x", "--export-record"]), /Pass a value/);
});

test("provenance reads brand-exports/<id>.json by default and an explicit --export-record path", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brand-provenance-"));
  try {
    fs.mkdirSync(path.join(dir, "brands"));
    const text = `${JSON.stringify({ ...gp, id: "acme" }, null, 2)}\n`;
    fs.writeFileSync(path.join(dir, "brands/acme.json"), text);
    assert.equal(brandProvenance("acme", {}, { dir }).state, PROVENANCE.UNMATCHED);
    const record = { kind: RECORD_KIND, workspace: "acme", fileName: "acme.json", brandSha256: sha256Hex(text), auditEntryId: 5, appleAcceptance: false };
    fs.mkdirSync(path.join(dir, "brand-exports"));
    fs.writeFileSync(path.join(dir, "brand-exports/acme.json"), JSON.stringify(record));
    assert.equal(brandProvenance("acme", {}, { dir }).state, PROVENANCE.MATCHED);
    fs.writeFileSync(path.join(dir, "brands/acme.json"), text.replace("Jacob", "Jakob"));
    assert.equal(brandProvenance("acme", {}, { dir }).state, PROVENANCE.EDITED);
    const elsewhere = path.join(dir, "download.json");
    fs.writeFileSync(elsewhere, "{not json");
    assert.equal(brandProvenance("acme", { recordPath: elsewhere }, { dir }).state, PROVENANCE.INVALID_RECORD);
    assert.throws(() => brandProvenance("missing", {}, { dir }), /No brand file/);
    // Source brands in brands/ are unaffected by export records kept elsewhere.
    assert.deepEqual(Object.keys(readSourceBrands(path.join(dir, "brands"))), ["acme"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
