// Fixed subprocess supervisor. IPC loss or deadline stops its entire POSIX group.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

let input = "", worker, stopped, timer, escalation, finished = false;
const finish = value => {
  if (finished) return;
  finished = true;
  clearTimeout(timer); clearTimeout(escalation);
  process.stdout.write(JSON.stringify({ ...value, supervisorPid: process.pid, workerPid: worker?.pid ?? null }),
    () => process.exit(value.state === "completed" ? 0 : 1));
};
const stop = reason => {
  if (stopped || finished) return;
  stopped = reason;
  if (!worker) return finish({ state: reason === "deadline" ? "expired" : "stopped", reason });
  // Supervisor is a dedicated session/group leader and handles TERM itself.
  try { process.kill(-process.pid, "SIGTERM"); } catch {}
  escalation = setTimeout(() => { try { process.kill(-process.pid, "SIGKILL"); } catch {} }, 150);
};
process.on("disconnect", () => stop("parent_disconnected"));
process.on("message", value => { if (value?.type === "stop") stop("operator_stop"); });
process.on("SIGTERM", () => { if (!stopped) stop("supervisor_terminated"); });
process.on("SIGINT", () => stop("supervisor_terminated"));
process.stdin.on("data", chunk => {
  input += chunk;
  if (Buffer.byteLength(input) > 32768) finish({ state: "failed", reason: "input_too_large" });
});
process.stdin.on("end", () => {
  try {
    const config = JSON.parse(input);
    if (config.mode !== "qualification" || !Number.isInteger(config.maxRuntimeMs) ||
      config.maxRuntimeMs < 1 || config.maxRuntimeMs > 2000 || !config.python || !config.workerPath ||
      createHash("sha256").update(readFileSync(config.workerPath)).digest("hex") !== config.workerFileDigest ||
      config.payload.command.mode !== "qualification") throw Error("invalid supervisor input");
    if (stopped) return;
    const remaining = Math.min(config.maxRuntimeMs, config.payload.command.expiresAt - Date.now());
    if (remaining <= 0) return finish({ state: "expired", reason: "deadline" });
    timer = setTimeout(() => stop("deadline"), remaining);
    worker = spawn(config.python, [config.workerPath], { shell: false, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", overflow = false;
    worker.stdout.on("data", bytes => {
      stdout += bytes;
      if (Buffer.byteLength(stdout) > 16384) { overflow = true; stop("output_bound"); }
    });
    // Never return worker stderr or user paths.
    worker.stderr.on("data", () => {});
    worker.stdin.on("error", () => {});
    worker.on("error", () => finish({ state: "failed", reason: "worker_start_failed" }));
    worker.on("close", code => {
      if (stopped) return finish({ state: stopped === "deadline" ? "expired" : "stopped", reason: stopped });
      if (code !== 0 || overflow) return finish({ state: "failed", reason: "worker_rejected" });
      try { finish({ state: "completed", result: JSON.parse(stdout) }); }
      catch { finish({ state: "failed", reason: "invalid_worker_result" }); }
    });
    worker.stdin.end(JSON.stringify(config.payload));
  } catch { finish({ state: "failed", reason: "supervisor_configuration_rejected" }); }
});