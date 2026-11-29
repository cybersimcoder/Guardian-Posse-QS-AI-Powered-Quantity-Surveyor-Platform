// Retired historical telemetry must not be recreated as a public download.
// The original harness records remain private and are not rewritten here.
import { it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

it("does not serve or regenerate the retired public telemetry copy", () => {
  expect(existsSync(resolve(ROOT,
    "artifacts/guardianposse-grid/public/testbed/pcm-telemetry.jsonl"))).toBe(false);
  expect(existsSync(resolve(ROOT, "artifacts/api-server/scripts/gen-telemetry-fixture.ts"))).toBe(false);
  const pkg = JSON.parse(readFileSync(resolve(ROOT, "artifacts/api-server/package.json"), "utf8"));
  expect(pkg.scripts["gen:telemetry-fixture"]).toBeUndefined();
});
