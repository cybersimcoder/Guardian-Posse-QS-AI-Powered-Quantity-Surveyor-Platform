const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { provisionChainKey } = require("./provision-nucleus-chain-key.cjs");
function fixture(text, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-nucleus-chain-"));
  const file = path.join(root, ".env.offline");
  try { fs.writeFileSync(file, text, { mode: 0o600 }); run(file); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test("a fresh installation creates a private separate key, exactly once", () => {
  fixture("SESSION_SECRET=synthetic-session\nKEEP=unchanged\n", file => {
    assert.deepEqual(provisionChainKey(file, {}), { status: "CREATED", changed: true });
    const after = fs.readFileSync(file, "utf8");
    assert.match(after, /NUCLEUS_FIELD_CHAIN_KEY=[a-f0-9]{64}\n/);
    assert.ok(after.startsWith("SESSION_SECRET=synthetic-session\nKEEP=unchanged\n"));
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.equal(provisionChainKey(file, {}).status, "PRESERVED");
    assert.equal(fs.readFileSync(file, "utf8"), after);
  });
});
for (const key of ["NUCLEUS_FIELD_CHAIN_KEY", "PLATFORM_ENCRYPTION_KEY"]) {
  test(`preserves existing ${key} and all configuration bytes`, () => {
    const before = `SESSION_SECRET='synthetic-session'\n${key}="synthetic-retained-key"\n`;
    fixture(before, file => {
      assert.equal(provisionChainKey(file, {}).status, "PRESERVED");
      assert.equal(fs.readFileSync(file, "utf8"), before);
    });
  });
}
test("an empty dedicated key cannot silently shadow a retained platform fallback", () => {
  fixture('NUCLEUS_FIELD_CHAIN_KEY=""\nPLATFORM_ENCRYPTION_KEY=synthetic-retained\n', file => {
    const before = fs.readFileSync(file, "utf8");
    assert.throws(() => provisionChainKey(file, {}), /EMPTY_DEDICATED_KEY_SHADOWS_FALLBACK/);
    assert.equal(fs.readFileSync(file, "utf8"), before);
  });
});
test("session-key reuse and process-only keys fail rather than rotate", () => {
  fixture("SESSION_SECRET=synthetic\nNUCLEUS_FIELD_CHAIN_KEY=synthetic\n", file =>
    assert.throws(() => provisionChainKey(file, {}), /SESSION_KEY_REUSE_REFUSED/));
  fixture("SESSION_SECRET=synthetic\n", file => {
    assert.throws(() => provisionChainKey(file, { PLATFORM_ENCRYPTION_KEY: "existing-process-key" }), /PERSIST_EXISTING/);
    assert.equal(fs.readFileSync(file, "utf8"), "SESSION_SECRET=synthetic\n");
  });
});
test("unsafe permissions and occupied provisioning locks fail closed", () => {
  fixture("SESSION_SECRET=synthetic\n", file => {
    fs.chmodSync(file, 0o644);
    assert.throws(() => provisionChainKey(file, {}), /PRIVATE_CONFIG_REQUIRED/);
    fs.chmodSync(file, 0o600);
    fs.writeFileSync(`${file}.nucleus-key.lock`, "occupied", { mode: 0o600 });
    assert.throws(() => provisionChainKey(file, {}), /EEXIST/);
    assert.equal(fs.readFileSync(`${file}.nucleus-key.lock`, "utf8"), "occupied");
  });
});
test("symlinks and duplicate key declarations are not silently adopted", () => {
  fixture("SESSION_SECRET=synthetic\n", file => {
    fs.symlinkSync(file, `${file}.link`);
    assert.throws(() => provisionChainKey(`${file}.link`, {}), /PRIVATE_CONFIG_REQUIRED/);
  });
  fixture("NUCLEUS_FIELD_CHAIN_KEY=one\nNUCLEUS_FIELD_CHAIN_KEY=two\n", file =>
    assert.throws(() => provisionChainKey(file, {}), /AMBIGUOUS_KEY_CONFIGURATION/));
});
