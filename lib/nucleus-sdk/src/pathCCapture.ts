import { spawn } from "node:child_process";
import type { Admission, SourceEvidence } from "./pathCProtocol.js";

export interface CaptureResult { bytes: Buffer; capture: SourceEvidence["capture"]; }
/** Passive, memory-only capture. No shell, sudo, routing changes or auto-start. */
export async function capturePathC(a: Admission, signal?: AbortSignal): Promise<CaptureResult> {
  if (process.platform !== "linux" || process.arch !== "arm64") throw Error("NATIVE_PI_REQUIRED");
  if (signal?.aborted) throw Error("CAPTURE_AUTHORITY_REVOKED");
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []; let size=0, stop="", settled=false;
    const child = spawn("/usr/bin/tcpdump", ["-i",a.sourceInterface,"-U","-s","0","-w","-","-p","-n"], {
      detached:true, stdio:["ignore","pipe","pipe"], env:{PATH:"/usr/bin:/bin",LANG:"C"},
    });
    const kill = (signal: NodeJS.Signals) => { if (child.pid) { try { process.kill(-child.pid, signal); } catch { /* already exited */ } } };
    let hard: ReturnType<typeof setTimeout> | undefined, deadline: ReturnType<typeof setTimeout>;
    const finish = (error?: Error) => {
      if (settled) return; settled=true; clearTimeout(deadline); clearTimeout(hard);
      signal?.removeEventListener("abort",aborted);
      if (error) { chunks.forEach(c=>c.fill(0)); reject(error); }
      else {
        const bytes = Buffer.concat(chunks); chunks.forEach(c=>c.fill(0));
        resolve({bytes,capture:{sourceInterface:a.sourceInterface,stop,fidelity:"UNQUALIFIED"}});
      }
    };
    const halt = (reason: string) => {
      if (stop) return;
      stop=reason; kill("SIGINT");
      hard=setTimeout(()=>{ kill("SIGKILL"); finish(Error("CAPTURE_SHUTDOWN_UNVERIFIED")); },500);
    };
    const aborted = () => halt("authority-revoked");
    signal?.addEventListener("abort",aborted,{once:true});
    deadline=setTimeout(()=>halt("time-limit"), Math.min(a.maxSeconds*1000, a.expiresAt-Date.now()));
    child.stdout.on("data",(part: Buffer)=>{
      if (stop) return;
      const remaining=a.maxBytes-size;
      const take=Buffer.from(part.subarray(0,remaining)); chunks.push(take); size+=take.length;
      if (size >= a.maxBytes) halt("byte-limit-pcap-may-end-mid-record");
    });
    child.stderr.resume(); // Do not retain packet diagnostics or infer mirror fidelity.
    child.on("error",()=>finish(Error("CAPTURE_UNAVAILABLE")));
    child.on("close",(code)=>{
      if (!stop || size === 0 || signal?.aborted) {
        finish(Error(signal?.aborted ? "CAPTURE_AUTHORITY_REVOKED" : code === 0 ? "CAPTURE_ENDED_BEFORE_LIMIT" : "CAPTURE_FAILED"));
        return;
      }
      if (child.pid) {
        try { process.kill(-child.pid,0); kill("SIGKILL"); finish(Error("CAPTURE_GROUP_STILL_RUNNING")); return; }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") { finish(Error("CAPTURE_GROUP_EXIT_UNKNOWN")); return; } }
      }
      finish();
    });
  });
}
