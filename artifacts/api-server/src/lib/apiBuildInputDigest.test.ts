import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { API_BUILD_INPUTS, assertApiBuildInputsUnchanged, computeApiBuildInputDigest } from "../../scripts/api-build-input-digest.js";

const root = mkdtempSync(path.join(os.tmpdir(), "api-delivery-inputs-"));
for (const input of API_BUILD_INPUTS) {
  const file = path.join(root, path.extname(input) ? input : `${input}/fixture.txt`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "original");
}
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("API delivery source freshness", () => {
  it.each([
    "scripts/pi-telemetry/pi-fleet-agent.mjs",
    "scripts/pi-telemetry/install-pi-fleet-agent.sh",
  ])("requires a new build after the delivered source changes: %s", source => {
    const before = computeApiBuildInputDigest(root);
    writeFileSync(path.join(root, source), "updated Pi delivery");
    expect(computeApiBuildInputDigest(root)).not.toBe(before);
  });

  it("does not create a build/integrity regeneration cycle", () => {
    const before = computeApiBuildInputDigest(root);
    for (const name of ["sovereign-package-manifest.json", "sovereign-package-shared-runtime-integrity.json"]) {
      const target = path.join(root, "artifacts/api-server/src/data", name);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, JSON.stringify({ regenerated: true }));
    }
    expect(computeApiBuildInputDigest(root)).toBe(before);
  });

  it("refuses a freshness marker when sources change after delivery staging starts", () => {
    const initial = computeApiBuildInputDigest(root);
    expect(() => assertApiBuildInputsUnchanged(root, initial)).not.toThrow();
    writeFileSync(path.join(root, "scripts/pi-telemetry/pi-fleet-agent.mjs"), "changed mid-build");
    expect(() => assertApiBuildInputsUnchanged(root, initial)).toThrow(/changed during the build/);
  });
});
