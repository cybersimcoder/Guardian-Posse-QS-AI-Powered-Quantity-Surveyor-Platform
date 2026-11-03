import { spawn } from "node:child_process";

function groupAlive(pid) {
  try { process.kill(-pid, 0); return true; }
  catch (e) { if (e.code === "ESRCH") return false; throw e; }
}
function killGroup(pid, signal) {
  try { process.kill(-pid, signal); }
  catch (e) { if (e.code !== "ESRCH") throw e; }
}
/** Fixed argv, scrubbed environment, bounded pipes and verified group exit.
 * onSpawn MUST durably retain the PID before payload bytes are released.
 */
export function runNativeWorker(binary, input, { deadline, cancelled, onSpawn, admissionPermit }) {
  if (admissionPermit !== undefined &&
      (!Buffer.isBuffer(admissionPermit) || admissionPermit.length !== 200))
    throw new Error("native_permit_contract_invalid");
  return new Promise((resolve, reject) => {
    const child = spawn(binary, [admissionPermit ? "--admitted-roundtrip" : "--roundtrip"], {
      detached: true, shell: false,
      stdio: admissionPermit ? ["pipe", "pipe", "pipe", "pipe"] : ["pipe", "pipe", "pipe"],
      env: { PATH: "/usr/bin:/bin", LC_ALL: "C" },
    });
    let stdout = "", bytes = 0, failure = null, exited = false, drained = false;
    let exitCode = null, settled = false, killAt = null;
    const abort = reason => {
      failure ??= reason;
      if (child.pid) {
        try { killGroup(child.pid, "SIGTERM"); killAt ??= Date.now() + 100; }
        catch { failure = "process_termination_unknown"; }
      }
    };
    function finish() {
      if (settled) return;
      let alive = false;
      try { alive = !!child.pid && groupAlive(child.pid); }
      catch { failure = "process_termination_unknown"; alive = true; }
      if (!alive && exited && (drained || failure)) {
        settled = true; clearInterval(watch);
        if (failure || exitCode !== 0) reject(new Error(failure ?? "worker_nonzero_exit"));
        else resolve(stdout);
      }
    }
    child.stdout.on("data", chunk => {
      bytes += chunk.length;
      if (bytes > (admissionPermit ? 16384 : 4096)) abort("worker_output_limit");
      else stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", chunk => {
      bytes += chunk.length;
      if (bytes > (admissionPermit ? 16384 : 4096)) abort("worker_output_limit");
      // Never persist arbitrary worker stderr or payload-bearing diagnostics.
    });
    child.stdout.on("error", () => abort("worker_stdout_failed"));
    child.stderr.on("error", () => abort("worker_stderr_failed"));
    child.stdin.on("error", () => abort("worker_stdin_failed"));
    if (admissionPermit) child.stdio[3].on("error", () => abort("worker_permit_failed"));
    child.on("error", () => {
      failure ??= "worker_spawn_failed";
      if (!child.pid) { exited = true; drained = true; }
      finish();
    });
    child.on("exit", code => { exited = true; exitCode = code; finish(); });
    child.on("close", () => { drained = true; finish(); });
    const watch = setInterval(() => {
      try {
        if (cancelled()) abort("authority_revoked");
        if (Date.now() >= deadline) abort("worker_deadline");
        // A leader that exited while descendants retain pipes is not complete.
        if (exited && child.pid && groupAlive(child.pid)) abort("worker_descendants");
        if (killAt && Date.now() >= killAt && child.pid) killGroup(child.pid, "SIGKILL");
        if (Date.now() >= deadline + 1500 && !settled) {
          settled = true; clearInterval(watch);
          if (child.pid) killGroup(child.pid, "SIGKILL");
          child.stdin.destroy(); child.stdout.destroy(); child.stderr.destroy();
          reject(new Error("process_termination_unknown"));
          return;
        }
      } catch { abort("authority_or_process_check_failed"); }
      finish();
    }, 20);
    child.once("spawn", () => {
      try {
        onSpawn(child.pid);
        if (cancelled() || Date.now() >= deadline) { abort("authority_revoked"); child.stdin.end(); }
        else {
          if (admissionPermit) child.stdio[3].end(admissionPermit);
          child.stdin.end(input);
        }
      } catch {
        abort("pid_journal_failed"); child.stdin.end();
      }
    });
  });
}
