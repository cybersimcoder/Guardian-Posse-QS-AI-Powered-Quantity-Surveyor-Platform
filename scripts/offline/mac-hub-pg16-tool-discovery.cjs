"use strict";
const fs = require("node:fs"), { spawnSync } = require("node:child_process");
function discover(io = fs, execute = spawnSync, uid = process.getuid(), home = process.env.HOME) {
  const tools = [];
  for (const base of ["/opt/homebrew", "/usr/local"]) {
    for (const name of ["pg_dump", "pg_restore"]) {
      const candidate = `${base}/opt/postgresql@16/bin/${name}`;
      let record = { candidate, state: "NOT_OBSERVED" };
      try {
        if (io.existsSync(candidate)) {
          const resolved = io.realpathSync(candidate), st = io.lstatSync(resolved);
          if (!new RegExp(`^${base}/Cellar/postgresql@16/[^/]+/bin/${name}$`).test(resolved) ||
              !st.isFile() || st.isSymbolicLink() ||
              ![0, uid].includes(st.uid) || (st.mode & 0o022) || !(st.mode & 0o111))
            record.state = "METADATA_REQUIRES_REVIEW";
          else {
            const r = execute(resolved, ["--version"], { encoding: "utf8",
              env: { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LC_ALL: "C" },
              timeout: 5000, killSignal: "SIGKILL", maxBuffer: 8192 });
            const m = new RegExp(`^${name} \\(PostgreSQL\\) (16\\.\\d+)(?:\\s|$)`).exec(r.stdout || "");
            record = !r.error && r.status === 0 && m
              ? { candidate, resolved, state: "VERSION_OBSERVED", version: m[1] }
              : { candidate, state: "VERSION_UNAVAILABLE" };
          }
        }
      } catch { record.state = "METADATA_UNAVAILABLE"; }
      tools.push(record);
    }
  }
  return { status: "EXISTING_PG16_TOOL_DISCOVERY", tools,
    databaseConnections: "NOT_RUN", backupsRestoresInstallsRelinksServiceChanges: "NOT_RUN",
    productionReady: false };
}
if (require.main === module || process.argv.length === 1) {
  if (process.platform !== "darwin" || process.getuid() === 0) {
    console.error("STOP: Run as the signed-in Mac user, without sudo.");
    process.exitCode = 1;
  } else console.log(JSON.stringify(discover(), null, 2));
}
module.exports = { discover };