import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const input = process.argv[2] === "--" ? process.argv[3] : process.argv[2];
assert(input && fs.existsSync(input), "Usage: node check-windows-x64-package.mjs <zip-or-extracted-directory>");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "lsoa-win-check-"));
try {
  let stage = input;
  if (input.toLowerCase().endsWith(".zip")) {
    if (process.platform === "win32") {
      execFileSync("tar", ["-xf", input, "-C", root]);
    } else {
      execFileSync("unzip", ["-q", input, "-d", root]);
    }
    stage = root;
  }
  const exe = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "Guardian Posse LSOA.exe" || entry.name === "guardian-posse-lsoa.exe") exe.push(full);
    }
  };
  walk(stage);
  assert.equal(exe.length, 1, "expected exactly one packaged Windows executable");
  const bytes = fs.readFileSync(exe[0]);
  assert.equal(bytes.toString("ascii", 0, 2), "MZ", "launcher is not a PE executable");
  const peOffset = bytes.readUInt32LE(0x3c);
  assert.equal(bytes.toString("ascii", peOffset, peOffset + 4), "PE\0\0", "invalid PE header");
  assert.equal(bytes.readUInt16LE(peOffset + 4), 0x8664, "launcher is not Windows x86_64");
  console.log("PACKAGE_STAGED_NOT_RUNNING: Windows x86_64 LSOA package structure verified.");
  console.log("GUI_STATE: NOT_CHECKED (this contract does not launch or claim the GUI is running).");
  console.log("MODEL_STATE: NOT_CHECKED (no Ollama endpoint or trained-model support is claimed).");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}