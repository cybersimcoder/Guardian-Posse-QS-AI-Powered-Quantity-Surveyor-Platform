import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sha256File } from "./file-digest.mjs";

test("bounded file digest matches SHA-256 across empty, partial and multiple chunks", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-digest-"));
  try {
    for (const length of [0, 123, 1024 * 1024, 3 * 1024 * 1024 + 19]) {
      const bytes = Buffer.alloc(length, 0xa5);
      const file = path.join(root, "input");
      fs.writeFileSync(file, bytes);
      assert.equal(sha256File(file), crypto.createHash("sha256").update(bytes).digest("hex"));
    }
    assert.throws(() => sha256File(path.join(root, "missing")));
    assert.throws(() => sha256File(root), /regular file/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});