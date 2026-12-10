import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";

const source = fs.readFileSync(new URL("./repair-pilot-postgres-quoting.sh", import.meta.url), "utf8");
const init = fs.readFileSync(new URL("./initialize-pilot-database.sh", import.meta.url), "utf8");
const python = source.split("<<'CONFIG_FIX'\n")[1].split("\nCONFIG_FIX")[0];
const raw = "listen_addresses = 127.0.0.1\npassword_encryption = scram-sha-256\n";
const fixed = "listen_addresses = '127.0.0.1'\npassword_encryption = 'scram-sha-256'\n";

function withConfig(text, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pg-quote-"));
  const file = path.join(dir, "postgresql.conf");
  fs.writeFileSync(file, text, { mode: 0o640 });
  try {
    fn(file, () => execFileSync("python3", ["-c", python, file],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test("quotes the exact observed values and preserves unrelated settings and mode", () => {
  withConfig(raw + "port = 5432\n", (file, run) => {
    run();
    assert.equal(fs.readFileSync(file, "utf8"), fixed + "port = 5432\n");
    assert.equal(fs.statSync(file).mode & 0o777, 0o640);
  });
});
test("the configuration transformation is idempotent", () => {
  withConfig(fixed, (file, run) => {
    run(); run();
    assert.equal(fs.readFileSync(file, "utf8"), fixed);
  });
});
for (const [name, text] of [
  ["missing setting", "listen_addresses = 127.0.0.1\n"],
  ["duplicate setting", raw + "listen_addresses = '*'\n"],
  ["unexpected listener", raw.replace("127.0.0.1", "'*'")],
  ["unexpected encryption", raw.replace("scram-sha-256", "'md5'")],
]) {
  test(`refuses ${name} without modifying the file`, () => {
    withConfig(text, (file, run) => {
      assert.throws(run);
      assert.equal(fs.readFileSync(file, "utf8"), text);
    });
  });
}
test("initialization quotes strings and parses config before service startup", () => {
  assert.ok(init.includes('--pgoption="listen_addresses=\'127.0.0.1\'"'));
  assert.ok(init.includes('--pgoption="password_encryption=\'scram-sha-256\'"'));
  assert.ok(init.indexOf('-C listen_addresses') < init.indexOf('systemctl start postgresql@15-gppilot.service'));
});
test("repair has no destructive database/disk operations and validates before startup", () => {
  assert.doesNotMatch(source, /mkfs|wipefs|pg_createcluster|pg_dropcluster|dropdb|rm -rf/);
  assert.ok(source.indexOf('cp --preserve=all') < source.indexOf("<<'CONFIG_FIX'"));
  assert.ok(source.indexOf('-C "$SETTING"') < source.indexOf('systemctl start'));
});
