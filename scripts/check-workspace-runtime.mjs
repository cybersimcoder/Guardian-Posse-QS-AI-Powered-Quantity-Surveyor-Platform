import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const minimum = pkg.engines.node.match(/^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/);
if (!minimum) throw Error("Unsupported workspace Node policy");

function verifyNode(executable) {
  const observed = JSON.parse(execFileSync(executable, [
    "-p", "JSON.stringify({version:process.versions.node,executable:process.execPath,groupBy:typeof Object.groupBy})",
  ], { encoding: "utf8" }));
  const version = observed.version.split(".").map(Number);
  const floor = minimum.slice(1, 4).map(Number);
  const atLeast = version[0] > floor[0] || (version[0] === floor[0] &&
    (version[1] > floor[1] || (version[1] === floor[1] && version[2] >= floor[2])));
  if (!atLeast || version[0] >= Number(minimum[4]) || observed.groupBy !== "function") {
    throw Error(`Workspace requires Node ${pkg.engines.node}; observed ${JSON.stringify(observed)}`);
  }
  return observed;
}

// pnpm's launcher can have an absolute interpreter unrelated to PATH. Its
// lifecycle environment supplies that interpreter separately from this child.
const child = verifyNode(process.execPath);
const managerPath = process.env.npm_node_execpath;
if (!managerPath) throw Error("Run this check through pnpm run check:runtime to inspect its lifecycle interpreter");
const manager = verifyNode(managerPath);
const agent = process.env.npm_config_user_agent ?? "";
if (!agent.startsWith(`pnpm/${pkg.engines.pnpm} `)) {
  throw Error(`Workspace requires pnpm ${pkg.engines.pnpm}`);
}
console.log(JSON.stringify({ child, packageManager: manager, pnpm: pkg.engines.pnpm,
  checker: fileURLToPath(import.meta.url) }, null, 2));
