import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { waitForNativeStartup } from "./fixtures/native-startup.mjs";

test("native fixture exposes the original startup failure instead of waiting for loadFile", async () => {
  const failure = new Error("Unclassified native IPC channel: synthetic:unknown");
  await assert.rejects(waitForNativeStartup(({ failed }) => failed(failure)), error => error === failure);
  await assert.rejects(waitForNativeStartup(() => { throw failure; }), error => error === failure);
});

test("native fixture bounds missing loadFile and clears its timer on every outcome", () => {
  // A long success/failure watchdog must not keep a finished child alive.
  // The outer bound also makes a cleanup regression fail rather than hang this suite.
  const fixture = new URL("./fixtures/native-startup.mjs", import.meta.url).href;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import { waitForNativeStartup } from ${JSON.stringify(fixture)};
    await waitForNativeStartup(({ loaded }) => loaded(), 60_000);
    const failure = new Error("synthetic boot failure");
    await assert.rejects(waitForNativeStartup(({ failed }) => failed(failure), 60_000),
      error => error === failure);
    await assert.rejects(waitForNativeStartup(() => { throw failure; }, 60_000),
      error => error === failure);
    await assert.rejects(waitForNativeStartup(() => {}, 20), /did not load within 20ms/);
    console.log("native startup fixture settled");
  `], { encoding: "utf8", timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /native startup fixture settled/);
});
