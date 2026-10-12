"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { verify } = require("./verify-mac-hub-review-source.cjs");
test("missing historical manifest fails with current-source guidance", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "review-source-"));
  try { assert.throws(() => verify(root), /Historical review manifest.*verify-mac-hub-source-pin/); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("retained historical manifests still verify exact bytes without claiming acceptance", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "review-source-"));
  try {
    fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
    fs.writeFileSync(path.join(root, "fixture.txt"), "review source", { mode: 0o644 });
    fs.writeFileSync(path.join(root, "scripts/offline/mac-hub-review-source.manifest.json"), JSON.stringify({
      schema: "gp.mac-hub.review-source.v1",
      files: [{ path: "fixture.txt", mode: "100644", sha256: crypto.createHash("sha256").update("review source").digest("hex") }],
      validation: { apiTypecheck: "NOT_RUN" },
    }));
    assert.equal(verify(root).productionReady, false);
    assert.equal(verify(root).signature, "NOT_PROVIDED");
    fs.writeFileSync(path.join(root, "fixture.txt"), "changed source");
    assert.throws(() => verify(root), /Source checksum mismatch/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
