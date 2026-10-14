import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import test from "node:test";

const source = readFileSync(new URL("./start.sh", import.meta.url), "utf8");
const assignment = source.match(/^_API_BASE="[^"\n]+"$/m)?.[0];

for (const [port, expected] of [["", "8080"], ["18080", "18080"], ["8123", "8123"]]) {
  test(`SDK receiver base uses the literal configured origin (${expected})`, () => {
    assert.ok(assignment, "single receiver-base assignment required");
    // Evaluate only this inert assignment, never execute the host startup script.
    const base = execFileSync("/bin/bash", ["-c", `${assignment}; printf '%s' "$_API_BASE"`], {
      encoding: "utf8", env: { PORT: port },
    });
    assert.equal(base, `http://localhost:${expected}`);
    for (const stream of ["heartbeat", "receipt"]) {
      assert.equal(new URL(`${base}/api/nucleus/field/${stream}`).pathname,
        `/api/nucleus/field/${stream}`);
    }
  });
}
