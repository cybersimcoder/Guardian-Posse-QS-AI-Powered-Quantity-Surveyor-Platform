import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { beginFrontendBuild, finishFrontendBuild } from "../../../scripts/lib/pi-web-build-provenance.mjs";

process.env.NODE_ENV = "production";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(root, "../..");
const provenance = beginFrontendBuild(workspaceRoot, "guardianposse-grid", process.env.BASE_PATH ?? "");
const { build } = await import("vite");
await build({ root, configFile: path.join(root, "vite.config.ts") });
execFileSync("python3", [path.join(workspaceRoot, "scripts/release-content-gate.py"),
  path.join(root, "dist/public")], { stdio: "inherit" });
finishFrontendBuild(workspaceRoot, provenance);
