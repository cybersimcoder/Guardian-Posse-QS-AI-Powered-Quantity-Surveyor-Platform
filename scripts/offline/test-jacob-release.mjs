import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { jacobCompatibility, jacobReleaseObservation, validateJacobRelease } from "../../lib/verigate-contract/src/jacob-release.mjs";
import { checkJacobSource } from "./check-jacob-release.mjs";
const contract = JSON.parse(fs.readFileSync(new URL("../../lib/verigate-contract/src/jacob-release.json", import.meta.url)));

test("full-Hub inventory is complete without eleven Apple applications", () => {
  const result = checkJacobSource();
  assert.equal(result.webModules, 11);
  assert.equal(result.deliveredFrontends, 1);
  assert.equal(result.moduleCapabilities, 10);
  assert.equal(result.customerFacingHubApps, 1);
  assert.equal(result.releaseReady, false);
  assert.equal(result.nativeSigning, "NOT_PERFORMED");
});
test("known exact versions remain candidates, missing and unknown versions never qualify", () => {
  assert.equal(jacobCompatibility(contract), "unknown");
  assert.equal(jacobCompatibility(contract, "unknown", contract.releaseId), "unknown");
  assert.equal(jacobCompatibility(contract, contract.desktopRelease, contract.releaseId), "candidate");
  assert.equal(jacobCompatibility(contract, contract.desktopRelease, contract.releaseId, 2), "incompatible");
  const two = structuredClone(contract);
  two.compatibility.push({desktopRelease:"hub-shell-2.0.0",cloudRelease:"other-cloud",protocolVersion:1,qualification:"candidate"});
  assert.equal(jacobCompatibility(two, contract.desktopRelease, "other-cloud"), "incompatible");
});
test("no label can manufacture qualified compatibility or change application identity", () => {
  for (const mutate of [
    c => { c.qualification = "qualified"; },
    c => { c.compatibility[0].qualification = "qualified"; },
    c => { c.bundleId = "new.identity"; },
    c => { c.components.push(c.components[0]); },
    c => { c.components[0].signing = ""; },
    c => { c.compatibility.push(c.compatibility[0]); },
    c => { c.compatibility = []; },
    c => { c.compatibility[0] = null; },
    c => { c.compatibility[0].cloudRelease = "different-source"; },
    c => { c.frontendDelivery.moduleIds.pop(); },
    c => { c.frontendDelivery.output = "../../outside"; },
  ]) {
    const changed = structuredClone(contract); mutate(changed);
    assert.throws(() => validateJacobRelease(changed));
  }
});
test("public observation omits native connection, owner and authorization claims", () => {
  const result = jacobReleaseObservation(contract);
  assert.equal(result.compatibilityStatus, "unknown");
  assert.equal(result.entryPath, "/jacob");
  assert.equal("isConnected" in result, false);
  assert.equal("userId" in result, false);
});
