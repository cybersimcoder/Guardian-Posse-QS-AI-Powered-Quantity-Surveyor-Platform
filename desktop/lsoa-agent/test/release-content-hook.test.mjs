import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import check from "../scripts/check-release-content.mjs";

test("native packaging checks the real staged resources and rejects retired content", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-native-content-"));
  try {
    const resources = path.join(root, "resources");
    fs.mkdirSync(resources);
    const file = path.join(resources, "readme.txt");
    fs.writeFileSync(file, "Nucleus and PCM");
    await check({ appOutDir: root, electronPlatformName: "linux" });
    fs.writeFileSync(file, "NeurPac");
    await assert.rejects(check({ appOutDir: root, electronPlatformName: "linux" }));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
