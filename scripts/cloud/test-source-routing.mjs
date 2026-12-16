import { test } from "node:test";
import assert from "node:assert/strict";
import { frontendSourceBase } from "./cloud-release.mjs";

test("clean cloud builds use source routing without a historical dist directory", () => {
  assert.equal(frontendSourceBase('kind = "web"\npreviewPath = "/"\n'), "/");
  assert.equal(frontendSourceBase('previewPath = "/sovereign-wl-composer/"\n'), "/sovereign-wl-composer/");
  for (const text of ["", 'previewPath = "//external/"', 'previewPath = "/../"', 'previewPath = "/missing-slash"',
    'previewPath = "/"\npreviewPath = "/other/"']) assert.throws(() => frontendSourceBase(text));
});
