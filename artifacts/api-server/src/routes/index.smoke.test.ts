/**
 * Pi install script — Node.js version-check drift guard
 *
 * Ensures the Node.js version check in Pi install script generators never
 * regresses to the broken split(\".\") pattern that caused
 * "SyntaxError: Invalid or unexpected token" on field Pis (the escaped quotes
 * became literal backslash-quotes inside bash single-quoted strings, which
 * Node.js cannot parse).
 *
 * Reads source files directly — does NOT import routes/index (which starts DB
 * connections and hangs the test runner).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join, resolve } from "path";

// Four levels up from artifacts/api-server/src/routes/ → repo root
const REPO_ROOT = resolve(import.meta.dirname, "../../../..");

const PI_SCRIPT_FILES = [
  "artifacts/api-server/src/routes/sc-pi-deploy.ts",
  "artifacts/api-server/src/routes/pi-telemetry.ts",
];

describe("Pi install script — Node.js version-check drift", () => {
  for (const rel of PI_SCRIPT_FILES) {
    it(`${rel} uses process.versions.node (safe pattern)`, () => {
      const src = readFileSync(join(REPO_ROOT, rel), "utf8");

      // Must use the safe pattern: process.versions.node (no 'v' prefix, no split needed)
      expect(src).toContain("process.versions.node");

      // Must NOT contain the broken patterns that produce literal backslash-quotes
      // inside bash single-quoted strings → SyntaxError on the Pi
      expect(src).not.toContain("process.version.slice(1).split");
      // These are the escape sequences that appear in TypeScript template literals
      // and produce \" in the generated script, which Node.js cannot parse
      expect(src).not.toMatch(/split\(\\+"\.\\"?\)/);
    });
  }
});
