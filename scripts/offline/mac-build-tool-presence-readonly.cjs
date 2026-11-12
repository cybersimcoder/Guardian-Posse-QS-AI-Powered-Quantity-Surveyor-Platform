"use strict";
// Bounded metadata check only. Never executes a package manager or creates files.
function inspectBuildToolPresence({ home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, node: Number(process.versions.node.split(".")[0]),
  uid: process.getuid?.(),
}, io = require("node:fs") } = {}) {
  const path = require("node:path");
  const stopped = reason => ({ status: "STOPPED", reason, writes: false, toolsExecuted: false });
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid === 0) return stopped("NATIVE_MAC_NODE22_USER_REQUIRED");
  try {
    if (!path.isAbsolute(home || "")) return stopped("INVALID_HOME");
    const h = io.lstatSync(home);
    if (!h.isDirectory() || h.isSymbolicLink() || h.uid !== host.uid) return stopped("UNSAFE_HOME");
    home = io.realpathSync(home);
    function entry(relative, kind) {
      const parts = relative.split("/");
      try {
        let s;
        for (let i = 1; i <= parts.length; i++) {
          s = io.lstatSync(path.join(home, ...parts.slice(0, i)));
          if (s.isSymbolicLink()) return { status: "LINK_NOT_FOLLOWED" };
          if (s.uid !== host.uid) return { status: "FOREIGN_OWNER_NOT_READ" };
          if (i < parts.length && !s.isDirectory()) return { status: "NOT_DIRECTORY" };
        }
        if (kind === "directory") return { status: s.isDirectory() ? "PRESENT" : "NOT_DIRECTORY" };
        if (!s.isFile()) return { status: "NOT_REGULAR" };
        if (kind !== "json") return { status: "PRESENT" };
        if (s.size > 65536) return { status: "OVERSIZED_NOT_READ" };
        return { status: "PRESENT", value: JSON.parse(io.readFileSync(path.join(home, relative), "utf8")) };
      } catch (e) {
        return { status: e.code === "ENOENT" ? "MISSING" : e.code === "EACCES" ? "INACCESSIBLE" : "UNREADABLE" };
      }
    }
    const source = "GuardianPosseHub-twelve-ccbab141b6e1-review";
    const staged = entry(source + "/.git/gp-source-staging.json", "json");
    const tools = [
      ["EXPECTED_PRIVATE", "GuardianPosseHub-governance-stage-pnpm10/private-pnpm-10.26.1", "package/"],
      ["HOME_COREPACK_CACHE", ".cache/node/corepack/v1/pnpm/10.26.1", ""],
      ["MAC_COREPACK_CACHE", "Library/Caches/node/corepack/v1/pnpm/10.26.1", ""],
    ].map(([location, root, prefix]) => {
      const pkg = entry(root + "/" + prefix + "package.json", "json");
      const cli = entry(root + "/" + prefix + "bin/pnpm.cjs", "file");
      return { location, directory: entry(root, "directory").status,
        packageMetadata: pkg.status, pnpm10261Metadata: pkg.status === "PRESENT" ?
          pkg.value?.name === "pnpm" && pkg.value?.version === "10.26.1" : null,
        cliFile: cli.status, inventory: location === "EXPECTED_PRIVATE" ?
          entry(root + "/inventory.json", "file").status : "NOT_APPLICABLE",
        qualification: "NOT_EXECUTED_OR_VERIFIED" };
    });
    return { status: "READ_ONLY_TOOL_PRESENCE", sourceDirectory: entry(source, "directory").status,
      stagingReceipt: staged.status, stagedSourcePinMatches: staged.status === "PRESENT" ?
        staged.value?.status === "SOURCE_STAGED_PLAN_ONLY" &&
        staged.value?.sourceCommit === "ccbab141b6e1101fefea2924ebe296e42d53d053" &&
        staged.value?.sourceTree === "171e7555dcdb3b66550a389399c591a017aecf7a" : null,
      tools, otherLocationsNotSearched: true, writes: false, toolsExecuted: false,
      networkRequested: false, buildRequested: false, productionReady: false };
  } catch { return stopped("READ_ONLY_PREREQUISITE_CHECK_FAILED"); }
}
module.exports = { inspectBuildToolPresence };
