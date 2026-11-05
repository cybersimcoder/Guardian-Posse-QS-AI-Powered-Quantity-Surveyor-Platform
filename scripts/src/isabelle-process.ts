import { spawn } from "node:child_process";

type KernelResult = { status: number | null; signal: string | null; stdout: string; stderr: string; error?: Error };

/** The Isabelle process manager must have its own group, on both Linux and macOS. */
export function runIsabelleProcess(binary: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<KernelResult> {
  return new Promise(resolve => {
    const child = spawn(binary, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "", size = 0, done = false;
    let failure: Error | undefined;
    let forceTimer: ReturnType<typeof setTimeout> | undefined;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (status: number | null, signal: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(forceTimer);
      clearTimeout(closeTimer);
      resolve({ status, signal, stdout, stderr, error: failure });
    };
    const signalGroup = (signal: NodeJS.Signals) => {
      try {
        if (process.platform === "win32") child.kill(signal);
        else if (child.pid) process.kill(-child.pid, signal);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") failure ??= error as Error;
      }
    };
    const stop = (error: Error) => {
      if (done || forceTimer) return;
      failure = error;
      signalGroup("SIGTERM");
      forceTimer = setTimeout(() => { signalGroup("SIGKILL"); finish(null, "SIGKILL"); }, 3_000);
    };
    const timer = setTimeout(() => stop(new Error("Isabelle kernel exceeded the 10-minute bound")), 600_000);
    const capture = (chunk: Buffer, target: "stdout" | "stderr") => {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) return stop(new Error("Isabelle output exceeded the 8 MiB bound"));
      if (target === "stdout") stdout += chunk.toString("utf8");
      else stderr += chunk.toString("utf8");
    };
    child.stdout.on("data", (chunk: Buffer) => capture(chunk, "stdout"));
    child.stderr.on("data", (chunk: Buffer) => capture(chunk, "stderr"));
    child.once("error", error => { failure = error; finish(null, null); });
    child.once("exit", () => {
      if (!done) closeTimer = setTimeout(() => stop(new Error("Isabelle exited without closing its output streams")), 5_000);
    });
    child.once("close", (status, signal) => finish(status, signal));
  });
}
