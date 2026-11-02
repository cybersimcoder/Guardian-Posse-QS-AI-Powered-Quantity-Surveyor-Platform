import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

const guide = readFileSync(new URL("../../docs/offline-edition/FULL_HUB_INSTALL.md", import.meta.url), "utf8");
const staging = guide.match(/<<'GP_STAGE'\n([\s\S]*?)\nGP_STAGE/)[1];
const pin = "0f0c1cd52597b0d27df80d766fea77fe081e540c";

function fixture(t, scenario = "success") {
  const root = mkdtempSync(join(tmpdir(), "gp-live-guide-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  mkdirSync(bin);
  const git = join(bin, "git");
  const calls = join(root, "calls");
  writeFileSync(git, `#!${process.execPath}
const fs = require("node:fs"), path = require("node:path");
const a = process.argv.slice(2), pin = ${JSON.stringify(pin)};
fs.appendFileSync(process.env.GP_TEST_CALLS, JSON.stringify(a) + "\\n");
if (a[0] === "ls-remote") {
  if (process.env.GP_TEST_SCENARIO === "auth-failure") process.exit(128);
  console.log((process.env.GP_TEST_SCENARIO === "branch-drift" ? "b".repeat(40) : pin) + "\\trefs/heads/master");
} else if (a[0] === "clone") {
  if (process.env.GP_TEST_SCENARIO === "clone-failure") process.exit(128);
  const dest = a.at(-1), scripts = path.join(dest, "scripts", "offline");
  fs.mkdirSync(scripts, {recursive:true});
  fs.writeFileSync(path.join(scripts, "verify-mac-hub-source-pin.sh"),
    process.env.GP_TEST_SCENARIO === "dirty-source" ? "exit 1\\n" : 'printf "SOURCE_PIN_VERIFIED %s\\\\n" "$2"\\n');
} else if (a.includes("rev-parse")) {
  console.log(process.env.GP_TEST_SCENARIO === "download-race" ? "c".repeat(40) : pin);
} else if (a.includes("checkout")) {
  if (!a.includes("--detach") || !a.includes(pin)) process.exit(2);
} else process.exit(2);
`, { mode: 0o700 });
  const destination = join(root, "candidate");
  return {
    destination,
    calls: () => existsSync(calls) ? readFileSync(calls, "utf8") : "",
    run: (approved = pin) => spawnSync("bash", ["-s", "--", destination, approved], {
      input: staging, encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`,
        GP_TEST_CALLS: calls, GP_TEST_SCENARIO: scenario },
    }),
  };
}

test("all documented shell blocks are syntactically valid without running host commands", () => {
  for (const [, block] of guide.matchAll(/```(?:sh|bash)\n([\s\S]*?)```/g)) {
    const result = spawnSync("bash", ["-n"], { input: block, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
});

test("live-branch staging checks both tips and detaches before source verification", t => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /SOURCE_PIN_VERIFIED/);
  const calls = f.calls();
  assert.match(calls, /refs\/heads\/master/);
  assert.match(calls, /refs\/remotes\/origin\/master/);
  assert.match(calls, /--no-checkout/);
  assert.match(calls, /--detach/);
  assert.doesNotMatch(calls, /install\.sh|start\.sh/);
});

for (const scenario of ["branch-drift", "auth-failure", "clone-failure", "download-race", "dirty-source"]) {
  test(`staging fails closed on ${scenario}`, t => {
    const f = fixture(t, scenario);
    assert.notEqual(f.run().status, 0);
    if (["branch-drift", "auth-failure", "clone-failure"].includes(scenario))
      assert.equal(existsSync(f.destination), false);
    else
      assert.equal(existsSync(f.destination), true, "retain failed candidate for inspection");
    if (scenario === "download-race") assert.doesNotMatch(f.calls(), /--detach/);
  });
}

test("occupied destination and invalid approval stop before network access", t => {
  const f = fixture(t);
  mkdirSync(f.destination);
  writeFileSync(join(f.destination, "retain"), "existing custody");
  assert.notEqual(f.run().status, 0);
  assert.equal(readFileSync(join(f.destination, "retain"), "utf8"), "existing custody");
  assert.equal(f.calls(), "");
  assert.notEqual(f.run("master").status, 0);
  assert.equal(f.calls(), "");
});

test("normal installation, migration, startup and recovery remain separately bounded", () => {
  assert.match(guide, /scripts\/offline\/install\.sh \\\n\s+--production-baseline --expected-source-commit/);
  assert.match(guide, /--migrate-from "\$GP_OLD_ROOT" --backup-restore-confirmed/);
  assert.match(guide, /Do \*\*not\*\* also run `start\.sh`/);
  assert.match(guide, /switching the old code directory back is \*\*not\*\*/);
  assert.doesNotMatch(guide, /Clone a reviewed runnable `main`/);
});
