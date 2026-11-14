// Same reviewed pnpm invocation/environment, with cooperative launch-harness abort.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { childEnvironment } from "./materialize-production-dependencies.mjs";
import { insist } from "./production-dependency-inputs.mjs";

export function trackedPreparationRunner() {
  const active = new Set();
  let aborted = false;
  return {
    get aborted() { return aborted; },
    abort() {
      aborted = true;
      for (const stop of active) stop("PREPARATION_ABORTED");
    },
    async run(cli, args, work, log, timeout = 600000) {
      insist(!aborted, "PREPARATION_ABORTED");
      const child = spawn(process.execPath,
        ["--no-addons", "--disable-proto=throw", "--no-global-search-paths", cli, ...args],
        { cwd: path.join(work, "source"), env: childEnvironment(work),
          detached: true, stdio: ["ignore", "pipe", "pipe"] });
      const chunks = [];
      let bytes = 0, closed = false, reason, deadline, termination, stop;
      const kill = () => {
        if (child.pid && !closed) {
          try { process.kill(-child.pid, "SIGKILL"); }
          catch (e) { if (e.code !== "ESRCH") reason = "PNPM_TERMINATION_UNKNOWN"; }
        }
      };
      try {
        const code = await new Promise((resolve, reject) => {
          stop = why => {
            reason ??= why;
            kill();
            termination ??= setTimeout(() => reject(Error("PNPM_TERMINATION_UNKNOWN")), 5000);
          };
          active.add(stop);
          deadline = setTimeout(() => stop("PNPM_TIMEOUT"), timeout);
          for (const stream of [child.stdout, child.stderr]) stream.on("data", raw => {
            bytes += raw.length;
            if (bytes > 1024 * 1024) stop("PNPM_OUTPUT_LIMIT");
            else chunks.push(raw);
          });
          child.on("error", () => stop("PNPM_SPAWN_FAILED"));
          child.on("close", code => { closed = true; resolve(code); });
        });
        insist(!reason && code === 0, reason ?? "PNPM_DEPLOYMENT_FAILED");
        return Buffer.concat(chunks).toString("utf8");
      } finally {
        active.delete(stop);
        clearTimeout(deadline); clearTimeout(termination);
        kill();
        fs.writeFileSync(log, Buffer.concat(chunks), { flag: "wx", mode: 0o600 });
        insist(closed, "PNPM_TERMINATION_UNKNOWN");
      }
    },
  };
}
