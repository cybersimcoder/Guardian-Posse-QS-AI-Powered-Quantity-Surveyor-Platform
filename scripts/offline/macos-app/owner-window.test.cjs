"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createOwnerWindowLoader } = require("./owner-window.cjs");
function window() {
  const urls = [], files = [];
  return { urls, files, isDestroyed: () => false,
    loadURL: async url => { urls.push(url); }, loadFile: async file => { files.push(file); } };
}
test("native enrolled desktop receives an origin-bound one-use handoff, not a JWT", async () => {
  const w = window();
  const url = "http://localhost:5173/#gp_mac_owner=" + "A".repeat(43);
  await createOwnerWindowLoader({ platform: "darwin", pinExists: () => true,
    appURL: "http://localhost:5173", issueURL: async () => url })(w);
  assert.deepEqual(w.urls, [url]); assert.equal(w.files.length, 0);
});
test("refused native proof never loads the guest URL", async () => {
  const w = window();
  await createOwnerWindowLoader({ platform: "darwin", pinExists: () => true,
    appURL: "http://localhost:5173", issueURL: async () => { throw Error("secret must not be logged"); } })(w);
  assert.equal(w.urls.length, 0); assert.match(w.files[0], /owner-access-error\.html$/);
});
test("unenrolled and non-Mac windows preserve their existing path without Keychain access", async () => {
  for (const [platform, enrolled] of [["darwin", false], ["linux", true], ["win32", true]]) {
    const w = window();
    await createOwnerWindowLoader({ platform, pinExists: () => enrolled, appURL: "http://localhost:5173",
      issueURL: async () => { throw Error("Keychain must not run"); } })(w);
    assert.deepEqual(w.urls, ["http://localhost:5173"]); assert.equal(w.files.length, 0);
  }
});
test("Jacob entry preserves the commissioned base without invoking owner proof for guests", async () => {
  const w = window();
  await createOwnerWindowLoader({ platform: "darwin", pinExists: () => false,
    appURL: "http://localhost:5173/customer/", entryPath: "jacob",
    issueURL: () => { throw Error("must not request owner proof"); } })(w);
  assert.deepEqual(w.urls, ["http://localhost:5173/customer/jacob"]);
});
