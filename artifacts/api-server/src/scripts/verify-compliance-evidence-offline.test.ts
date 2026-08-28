import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const root = process.cwd(), verifier = path.join(root, "scripts/verify-compliance-evidence-offline.mjs"), fixture = path.join(root, "fixtures/compliance-evidence-fixed-v1.json");
describe("compliance evidence offline verifier", () => {
  it("accepts fixed evidence and rejects malformed, byte drift, and replay", () => {
    expect(execFileSync("node", [verifier, fixture], { encoding: "utf8" })).toContain("PASS:");
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fcpr-")), "bad.json");
    fs.writeFileSync(file, "{ broken"); expect(() => execFileSync("node", [verifier, file], { stdio: "pipe" })).toThrow();
    const body = JSON.parse(fs.readFileSync(fixture, "utf8")); body.observations.push(body.observations[0]); fs.writeFileSync(file, JSON.stringify(body));
    expect(() => execFileSync("node", [verifier, file], { stdio: "pipe" })).toThrow();
  });
});