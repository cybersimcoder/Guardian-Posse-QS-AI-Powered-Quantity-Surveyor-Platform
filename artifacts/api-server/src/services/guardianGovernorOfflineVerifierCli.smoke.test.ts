import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const artifactRoot = fileURLToPath(new URL("../../", import.meta.url));

function verify(fixture: string) {
  return spawnSync(
    process.execPath,
    ["./scripts/verify-guardian-governor-offline.mjs", `./fixtures/${fixture}`],
    { cwd: artifactRoot, encoding: "utf8" },
  );
}

describe("Guardian Governor offline verifier CLI", () => {
  it("accepts the fixed valid receipt chain", () => {
    expect(verify("guardian-governor-valid-v1.json").status).toBe(0);
  });

  it("rejects a tampered receipt chain", () => {
    expect(verify("guardian-governor-tampered-v1.json").status).toBe(1);
  });
});