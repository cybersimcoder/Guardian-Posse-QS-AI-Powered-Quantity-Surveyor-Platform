import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Fixed receiver entry point, bounded IO and no inherited application secrets. */
export function receiverCall(config, operation, envelope, signal) {
  if (!["accept", "readback"].includes(operation)) return Promise.reject(Error("operation_denied"));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL("./receiver.mjs", import.meta.url)),
      "--config", config], { shell: false, env: { PATH: "/usr/bin:/bin", LC_ALL: "C" },
      stdio: ["pipe", "pipe", "pipe"] });
    let bytes = 0, stdout = "", settled = false, failure;
    const abort = () => { failure = Error("receiver_cancelled"); child.kill("SIGKILL"); };
    const timer = setTimeout(abort, 5000);
    if (signal?.aborted) abort();
    signal?.addEventListener("abort", abort, { once: true });
    const finish = (error, result) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener("abort", abort);
      error ? reject(error) : resolve(result);
    };
    for (const stream of [child.stdout, child.stderr]) stream.on("data", b => {
      bytes += b.length;
      if (bytes > 65536) abort();
      else if (stream === child.stdout) stdout += b.toString();
    });
    child.on("error", e => finish(e));
    child.stdin.on("error", () => { failure = Error("receiver_input_failed"); child.kill("SIGKILL"); });
    child.on("close", code => {
      if (failure || code !== 0) return finish(failure ?? Error("receiver_denied"));
      try { finish(null, JSON.parse(stdout)); } catch { finish(Error("receiver_reply_invalid")); }
    });
    const input = JSON.stringify({ operation, envelope });
    if (Buffer.byteLength(input) > 32768) { failure = Error("receiver_input_bound"); child.kill("SIGKILL"); }
    else child.stdin.end(input);
  });
}
