#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "scripts", "pcm4-ceremony-kit");
const stage = path.join(root, "release", "pcm4-codebook-ceremony-kit");
const archive = path.join(root, "release", "pcm4-codebook-ceremony-kit.tar.gz");

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.dirname(stage), { recursive: true });
fs.cpSync(source, stage, { recursive: true });
fs.cpSync(path.join(root, "lib", "nucleus-sdk", "dist"), path.join(stage, "sdk"), { recursive: true });
fs.writeFileSync(path.join(stage, "sdk", "package.json"), '{"type":"module"}\n');
fs.chmodSync(path.join(stage, "ceremony.mjs"), 0o755);

const result = spawnSync("tar", [
  "-czf", archive,
  "--owner=0", "--group=0",
  "--sort=name",
  "--mtime=UTC 2026-01-01",
  "-C", path.dirname(stage),
  path.basename(stage),
], { stdio: "inherit" });
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(archive);