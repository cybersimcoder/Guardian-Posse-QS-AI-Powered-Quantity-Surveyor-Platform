#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { validateReleaseCatalogue, getPlatformRelease } from "../../lib/verigate-contract/src/release-catalogue.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const cataloguePath = path.join(root, "config/gpjacob-release-catalogue.json");
const loadCatalogue = () => JSON.parse(fs.readFileSync(cataloguePath, "utf8"));

test("canonical GPJacob release catalogue validates and separates roles cleanly", () => {
  const catalogue = validateReleaseCatalogue(loadCatalogue());
  assert.equal(catalogue.product, "GPJacob");
  assert.deepEqual([...catalogue.agentChoices].sort(), ["jacob", "jill"]);
  assert.equal(catalogue.roles["gpjacob-hub"].primaryTarget, "macos");
  for (const roleId of ["jacob-desktop", "gpjacob-hub"]) {
    for (const platformId of ["windows", "macos", "linux"]) {
      const entry = getPlatformRelease(catalogue, roleId, platformId);
      assert.ok(entry, `missing ${roleId}/${platformId}`);
      assert.equal(entry.downloadUrl, null, `unreleased ${roleId}/${platformId} must not carry a downloadUrl`);
      assert.equal(entry.publisherVerification.verified, false);
    }
  }
});

test("rejects missing metadata, wrong product, and mismatched OS", () => {
  const wrongProduct = loadCatalogue();
  wrongProduct.product = "Kojie Field Toolkit";
  assert.throws(() => validateReleaseCatalogue(wrongProduct), /unexpected product identity/);

  const wrongOs = loadCatalogue();
  wrongOs.roles["jacob-desktop"].platforms[0].os = "darwin";
  assert.throws(() => validateReleaseCatalogue(wrongOs), /mismatched platform\/os/);
});

test("rejects fabricated download URLs, pending hashes claiming released, and legacy Field Toolkit confusion", () => {
  const fabricatedUrl = loadCatalogue();
  fabricatedUrl.roles["jacob-desktop"].platforms[0].downloadUrl = "#download-0.1.0";
  assert.throws(() => validateReleaseCatalogue(fabricatedUrl), /must not advertise a downloadUrl/);

  const pendingReleased = loadCatalogue();
  pendingReleased.roles["jacob-desktop"].platforms[1].availability = "released";
  pendingReleased.roles["jacob-desktop"].platforms[1].downloadUrl = "https://example.test/jacob.dmg";
  pendingReleased.roles["jacob-desktop"].platforms[1].publisherVerification.verified = true;
  pendingReleased.roles["jacob-desktop"].platforms[1].integrity.value = "pending";
  assert.throws(() => validateReleaseCatalogue(pendingReleased), /requires a 64-hex sha256 digest/);

  const fieldToolkit = loadCatalogue();
  fieldToolkit.roles["jacob-desktop"].platforms[2].sourceIdentity = "Kojie Field Toolkit 0.1.0";
  assert.throws(() => validateReleaseCatalogue(fieldToolkit), /legacy Field Toolkit/);

  const fakeHubRelease = loadCatalogue();
  const macHub = fakeHubRelease.roles["gpjacob-hub"].platforms[0];
  macHub.availability = "released";
  macHub.downloadUrl = "https://example.test/hub.pkg";
  macHub.integrity.value = "a".repeat(64);
  macHub.publisherVerification.verified = true;
  assert.throws(() => validateReleaseCatalogue(fakeHubRelease), /source-installer-tools must never be marked as a released/);
});
