import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MODULE_IDS } from "./module-ids.mjs";

// Retain workspace library/backend builds, but never rebuild retired frontend
// wrappers as separate applications in the normal Jacob release path.
const args = [
  "-r", "--if-present",
  ...MODULE_IDS.flatMap(id => ["--filter", `!@workspace/${id}`]),
  "run", "build",
];
if (process.argv.includes("--print-command")) {
  console.log(JSON.stringify(["pnpm", ...args]));
} else {
  const result = spawnSync("pnpm", args, {
    cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."),
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.signal) throw new Error(`Unified build terminated: ${result.signal}`);
  process.exitCode = result.status ?? 1;
}
