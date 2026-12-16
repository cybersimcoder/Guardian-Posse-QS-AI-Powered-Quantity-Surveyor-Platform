import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = name => readFileSync(path.join(root, name));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const base = "lib/brand-tokens/assets/jacob";
const manifest = JSON.parse(read(`${base}/manifest.json`));

test("all derived assets bind to approved repository artwork, not an attachment or URL", () => {
  assert.equal(manifest.source, "artifacts/guardian-qs/src/assets/jacob-nuclear-landing.png");
  assert.equal(sha(read(manifest.source)), manifest.sourceSha256);
  assert.match(manifest.authority, /unsigned.*not signing or native acceptance/);
  for (const [name, hash] of Object.entries(manifest.files)) {
    assert.ok(!name.includes("..") && !name.includes("attached_assets") && !name.includes("://"));
    assert.equal(sha(read(name)), hash, `Asset drift: ${name}`);
  }
});

test("web, shared navigation and native renderer use the same character bytes", () => {
  assert.deepEqual(read(`${base}/jacob-256.png`), read("lib/brand-tokens/src/assets/jacob-icon-256.png"));
  assert.deepEqual(read(`${base}/jacob-128.png`), read("desktop/lsoa-agent/src-renderer/assets/jacob-icon-128.png"));
  assert.deepEqual(read("lib/brand-tokens/src/assets/jacob-workwear.webp"),
    read("desktop/lsoa-agent/src-renderer/assets/jacob-nuclear.webp"));
  assert.deepEqual(read(`${base}/jacob-32.png`),
    read("artifacts/guardian-qs/public/jacob-icons/jacob-32.png"));
});

test("native icon formats and Apple iconset are actual local assets", () => {
  assert.equal(read(`${base}/jacob.icns`).toString("ascii", 0, 4), "icns");
  assert.deepEqual([...read(`${base}/jacob.ico`).subarray(0, 4)], [0, 0, 1, 0]);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const suffix of ["", "@2x"]) {
      const bytes = read(`${base}/icon.iconset/icon_${size}x${size}${suffix}.png`);
      const expected = size * (suffix ? 2 : 1);
      assert.equal(bytes.readUInt32BE(16), expected);
      assert.equal(bytes.readUInt32BE(20), expected);
    }
  }
});
