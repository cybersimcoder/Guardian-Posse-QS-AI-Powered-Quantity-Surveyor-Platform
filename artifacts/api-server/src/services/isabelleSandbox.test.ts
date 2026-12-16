import { afterEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { IsabelleSandbox, sandboxFileHash, type SandboxPlan } from "./isabelleSandbox.js";

const script = fileURLToPath(new URL("../../../../scripts/spiderclaw-pi/isabelle-boundary-isolate.sh", import.meta.url));
const probe = fileURLToPath(new URL("../../../../scripts/spiderclaw-pi/isabelle-boundary-probe.cjs", import.meta.url));
const roots: string[] = [];
const stores: IsabelleSandbox[] = [];
// Actual namespace/process launches are opt-in. Unrun cases are NOT acceptance.
const isolated = it.runIf(process.env.GP_ISABELLE_ISOLATION_TESTS === "1");
function fixture(kind: SandboxPlan["kind"] = "boundary-probe") {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-governed-worker-test-"));
  roots.push(directory);
  const plan: SandboxPlan = { kind, isolationScript: script, probeFile: probe,
    digest: sandboxFileHash(script), sourceDigest: sandboxFileHash(probe) };
  const core = new IsabelleSandbox(directory, plan);
  stores.push(core);
  const job = core.request("GPRTOS_Properties");
  const approve = (ttl = 60_000) => core.recordVerifiedApproval(
    job.id, job.digest, "test-admin-composition", `test-reviewed:${job.id}`, Date.now() + ttl,
  );
  return { core, job, approve, directory, plan };
}
afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});
describe("real local broker and fixed isolated worker (NOT Isabelle/RTOS acceptance)", () => {
  it("denies direct entry without authority with zero starts", async () => {
    const { core, job } = fixture();
    expect(await core.execute(job.id, job.digest)).toEqual({ status: "DENIED", rootStarts: 0 });
    expect(core.verifyLedger()).toBe(true);
  });
  it("rejects an approval for a different payload", () => {
    const { core, job } = fixture();
    expect(() => core.recordVerifiedApproval(job.id, "forged", "admin", "ref", Date.now() + 5000)).toThrow();
    expect(core.inspect(job.id)?.state).toBe("REQUESTED");
  });
  it("denies substituted execution payload without spending approval", async () => {
    const { core, job, approve } = fixture(); approve();
    expect(await core.execute(job.id, "substituted")).toEqual({ status: "DENIED", rootStarts: 0 });
    expect(core.inspect(job.id)?.state).toBe("APPROVED");
  });
  it("revocation wins before consumption", async () => {
    const { core, job, approve } = fixture(); approve();
    expect(core.revoke(job.id)).toBe("REVOKED");
    expect(await core.execute(job.id, job.digest)).toEqual({ status: "DENIED", rootStarts: 0 });
  });
  it("expiry denies without a fake clock", async () => {
    const { core, job, approve } = fixture(); approve(40);
    await new Promise(r => setTimeout(r, 65));
    expect(await core.execute(job.id, job.digest)).toEqual({ status: "DENIED", rootStarts: 0 });
  });
  isolated("launches a real network/filesystem isolated probe once and retains its result", async () => {
    const { core, job, approve } = fixture(); approve();
    const result = await core.execute(job.id, job.digest);
    expect(result).toMatchObject({ status: "COMPONENT_PASS", rootStarts: 1, kernelChecked: false,
      probe: { privateHostHidden: true, networkDenied: true } });
    expect(core.revoke(job.id)).toBe("TOO_LATE");
    expect(await core.execute(job.id, job.digest)).toEqual({ status: "DENIED", rootStarts: 0 });
    expect(core.inspect(job.id)).toMatchObject({ selectedProfileComplete: false, productionReady: false, ledgerIntegrity: true });
  });
  isolated("persists the spend across closing and reopening the broker", async () => {
    const { core, job, approve, directory, plan } = fixture(); approve();
    expect((await core.execute(job.id, job.digest)).status).toBe("COMPONENT_PASS");
    core.close(); stores.splice(stores.indexOf(core), 1);
    const reopened = new IsabelleSandbox(directory, plan); stores.push(reopened);
    expect(await reopened.execute(job.id, job.digest)).toEqual({ status: "DENIED", rootStarts: 0 });
  });
  isolated("late revocation cannot refund an already committed entry", async () => {
    const { core, job, approve } = fixture(); approve();
    const executing = core.execute(job.id, job.digest);
    expect(core.revoke(job.id)).toBe("TOO_LATE");
    expect((await executing).status).toBe("COMPONENT_PASS");
  });
  isolated("shared durable slot stops a second job in another broker instance", async () => {
    const { core, job, approve, directory, plan } = fixture(); approve();
    const other = new IsabelleSandbox(directory, plan); stores.push(other);
    const second = other.request("PCM_Compositions");
    other.recordVerifiedApproval(second.id, second.digest, "admin", "ref", Date.now() + 60_000);
    const executing = core.execute(job.id, job.digest);
    expect(await other.execute(second.id, second.digest)).toEqual({ status: "BUSY", rootStarts: 0 });
    expect(other.inspect(second.id)?.state).toBe("APPROVED");
    expect((await executing).status).toBe("COMPONENT_PASS");
  });
  it("uncertain retained spend stays non-replayable and holds its slot", async () => {
    const { core, job, approve, directory } = fixture(); approve();
    // Inject a crash-left persistent state, not a claimed observed OS crash.
    const db = new DatabaseSync(path.join(directory, "broker.sqlite"));
    db.prepare("UPDATE jobs SET state='SPENT' WHERE id=?").run(job.id);
    db.prepare("INSERT INTO slot VALUES(1,?)").run(job.id); db.close();
    expect(await core.execute(job.id, job.digest)).toEqual({ status: "DENIED", rootStarts: 0 });
    expect(core.revoke(job.id)).toBe("TOO_LATE");
  });
  isolated("serializes duplicate entry from independent actual Node processes", async () => {
    const { job, approve, directory, plan } = fixture(); approve();
    const modulePath = fileURLToPath(new URL("./isabelleSandbox.ts", import.meta.url));
    const run = () => new Promise<any>((resolve, reject) => {
      const code = `import {IsabelleSandbox} from ${JSON.stringify(modulePath)};
        const c=new IsabelleSandbox(${JSON.stringify(directory)},${JSON.stringify(plan)});
        console.log(JSON.stringify(await c.execute(${JSON.stringify(job.id)},${JSON.stringify(job.digest)})));c.close();`;
      const child = spawn(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", code],
        { env: { PATH: "/usr/bin:/bin" }, stdio: ["ignore", "pipe", "pipe"] });
      let output = "", diagnostics = "";
      child.stdout.on("data", b => { output += b; });
      child.stderr.on("data", b => { diagnostics += b; });
      child.once("error", reject);
      child.once("close", code => code === 0 ? resolve(JSON.parse(output.trim())) : reject(Error(`test_worker_failed:${diagnostics}`)));
    });
    const results = await Promise.all([run(), run()]);
    expect(results.filter(r => r.status === "COMPONENT_PASS")).toHaveLength(1);
    expect(results.filter(r => r.status === "DENIED")).toHaveLength(1);
    expect(results.reduce((n, r) => n + (r.rootStarts ?? 0), 0)).toBe(1);
  });
  it("does not turn unsupported real proof evaluation into a passing probe", async () => {
    const { core, job, approve } = fixture("isabelle"); approve();
    expect(await core.execute(job.id, job.digest)).toEqual({ status: "BLOCKED", rootStarts: 0 });
    expect(core.inspect(job.id)?.selectedProfileComplete).toBe(false);
  });
  it("fails closed on retained evidence corruption", async () => {
    const { core, job, approve, directory } = fixture(); approve();
    const db = new DatabaseSync(path.join(directory, "broker.sqlite"));
    db.exec("UPDATE events SET digest='corrupted' WHERE seq=1"); db.close();
    expect(core.verifyLedger()).toBe(false);
    expect(core.inspect(job.id)?.state).toBe("UNKNOWN");
    await expect(core.execute(job.id, job.digest)).rejects.toThrow("evidence_integrity_failure");
  });
  it("refuses changed worker code after approval", async () => {
    const { core, directory, plan } = fixture();
    const changed = new IsabelleSandbox(directory, { ...plan, digest: "different" }); stores.push(changed);
    const job = changed.request("PCM_Compositions");
    changed.recordVerifiedApproval(job.id, job.digest, "admin", "ref", Date.now() + 5000);
    expect(await changed.execute(job.id, job.digest)).toEqual({ status: "BLOCKED", rootStarts: 0 });
  });
});
