/**
 * Local sandbox broker. Not a production authority or native RTOS scheduler.
 * Approval entry points are trusted composition APIs, never worker CLI flags.
 */
import type { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const ISABELLE_SESSIONS = [
  "LegalVerify_Compliance", "VeriGate_Trust", "GPRTOS_Properties", "PCM_Compositions",
] as const;
type State = "REQUESTED" | "APPROVED" | "REVOKED" | "SPENT" | "COMPONENT_PASS" | "FAILED" | "UNKNOWN";
type Job = {
  id: string; digest: string; payload: string; state: State; expires: number;
  approver: string | null; approvalReference: string | null;
};
export const sandboxHash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const sandboxFileHash = (file: string) =>
  createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/** A server-owned fixture, never a shell/command/executable supplied by a request. */
export type SandboxPlan = {
  kind: "boundary-probe" | "isabelle";
  digest: string;
  sourceDigest: string;
  // Paths exist only in the trusted server configuration, never in request data.
  isolationScript: string;
  probeFile: string;
};

export class IsabelleSandbox {
  #db: DatabaseSync;
  #root: string;
  #plan: SandboxPlan;
  #active = false;
  constructor(directory: string, plan: SandboxPlan) {
    if (!path.isAbsolute(directory)) throw Error("absolute_private_directory_required");
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const st = fs.lstatSync(directory);
    if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077)) {
      throw Error("private_directory_required");
    }
    this.#root = fs.realpathSync(directory);
    const database = path.join(this.#root, "broker.sqlite");
    if (fs.existsSync(database) && fs.lstatSync(database).isSymbolicLink()) throw Error("database_symlink");
    // Importing the default-off route must remain safe on runtimes lacking SQLite.
    const sqlite = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
    this.#db = new sqlite.DatabaseSync(database);
    fs.chmodSync(database, 0o600);
    this.#db.exec(`
      PRAGMA busy_timeout=5000;
      PRAGMA journal_mode=DELETE;
      PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY, digest TEXT NOT NULL, payload TEXT NOT NULL,
        state TEXT NOT NULL, expires INTEGER NOT NULL,
        approver TEXT, approvalReference TEXT
      );
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY, job TEXT NOT NULL, payload TEXT NOT NULL,
        previous TEXT NOT NULL, digest TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS slot (id INTEGER PRIMARY KEY CHECK(id=1), job TEXT UNIQUE NOT NULL);
    `);
    this.#plan = Object.freeze({ ...plan });
  }
  close() {
    if (this.#active) throw Error("worker_active");
    this.#db.close();
  }
  #transaction<T>(fn: () => T): T {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      if (!this.verifyLedger()) throw Error("evidence_integrity_failure");
      const result = fn(); this.#db.exec("COMMIT"); return result;
    }
    catch (error) { this.#db.exec("ROLLBACK"); throw error; }
  }
  #row(id: string) {
    return this.#db.prepare("SELECT * FROM jobs WHERE id=?").get(id) as Job | undefined;
  }
  #event(id: string, type: string, detail: Record<string, unknown> = {}) {
    const prior = this.#db.prepare("SELECT digest FROM events ORDER BY seq DESC LIMIT 1").get() as { digest: string } | undefined;
    const previous = prior?.digest ?? "";
    const payload = JSON.stringify({ job: id, type, at: Date.now(), ...detail });
    const digest = sandboxHash({ previous, payload });
    this.#db.prepare("INSERT INTO events(job,payload,previous,digest) VALUES(?,?,?,?)")
      .run(id, payload, previous, digest);
  }
  request(session: typeof ISABELLE_SESSIONS[number]) {
    if (!ISABELLE_SESSIONS.includes(session)) throw Error("session_not_allowlisted");
    const id = randomUUID();
    const payload = JSON.stringify({
      schema: "gp.isabelle.sandbox-job.v1", id, session,
      planDigest: this.#plan.digest, sourceDigest: this.#plan.sourceDigest,
      evidenceClass: this.#plan.kind === "boundary-probe" ? "BOUNDARY_PROBE_NOT_ISABELLE" : "ISABELLE_REQUEST",
    });
    const digest = sandboxHash(JSON.parse(payload));
    this.#transaction(() => {
      this.#db.prepare("INSERT INTO jobs VALUES(?,?,?,?,?,?,?)")
        .run(id, digest, payload, "REQUESTED", 0, null, null);
      this.#event(id, "REQUESTED", { digest });
    });
    return { id, digest, session };
  }
  /** Only call after existing authenticated admin/approval-record validation. */
  recordVerifiedApproval(id: string, digest: string, approver: string, reference: string, expires: number) {
    if (!approver || !reference || !Number.isSafeInteger(expires) ||
        expires <= Date.now() || expires > Date.now() + 15 * 60_000) throw Error("invalid_approval");
    this.#transaction(() => {
      const row = this.#row(id);
      if (!row || row.digest !== digest || row.state !== "REQUESTED") throw Error("approval_binding_mismatch");
      this.#db.prepare("UPDATE jobs SET state='APPROVED',expires=?,approver=?,approvalReference=? WHERE id=?")
        .run(expires, approver, reference, id);
      this.#event(id, "APPROVED", { digest, expires, approver, approvalReference: reference });
    });
  }
  revoke(id: string) {
    return this.#transaction(() => {
      const row = this.#row(id);
      if (!row) return "NOT_FOUND";
      if (!["REQUESTED", "APPROVED"].includes(row.state)) return "TOO_LATE";
      this.#db.prepare("UPDATE jobs SET state='REVOKED' WHERE id=?").run(id);
      this.#event(id, "REVOKED");
      return "REVOKED";
    });
  }
  inspect(id: string) {
    const row = this.#row(id);
    if (!row) return null;
    const events = this.#db.prepare("SELECT seq,payload,previous,digest FROM events WHERE job=? ORDER BY seq").all(id);
    return {
      id: row.id, digest: row.digest, state: this.verifyLedger() ? row.state : "UNKNOWN",
      expires: row.expires, events, ledgerIntegrity: this.verifyLedger(),
      selectedProfileComplete: false, productionReady: false,
      blockers: [
        "ISABELLE_KERNEL_SESSIONS_NOT_VERIFIED", "NATIVE_RTOS_DISPATCH_NOT_WIRED",
        "PRODUCTION_SUPERVISOR_QUALIFICATION_PENDING",
      ],
    };
  }
  verifyLedger() {
    let previous = "";
    for (const row of this.#db.prepare("SELECT payload,previous,digest FROM events ORDER BY seq").all() as {
      payload: string; previous: string; digest: string;
    }[]) {
      if (row.previous !== previous || row.digest !== sandboxHash({ previous, payload: row.payload })) return false;
      previous = row.digest;
    }
    return true; // Unkeyed local integrity only, NOT an independent signature.
  }
  /**
   * Sole launch path: no public spawn callback, raw command or permit argument.
   * COMMIT ambiguity never reaches spawn; restart/duplicates cannot resume SPENT.
   */
  async execute(id: string, expectedDigest: string) {
    if (this.#active) return { status: "BUSY", rootStarts: 0 };
    const admission = this.#transaction(() => {
      const row = this.#row(id);
      if (!row || row.digest !== expectedDigest || row.state !== "APPROVED" ||
          !row.approver || !row.approvalReference || row.expires <= Date.now()) {
        this.#event(id, "DENIED");
        return "DENIED";
      }
      if (this.#db.prepare("SELECT job FROM slot WHERE id=1").get()) return "BUSY";
      const intent = JSON.parse(row.payload);
      if (sandboxHash(intent) !== row.digest || intent.planDigest !== this.#plan.digest ||
          intent.sourceDigest !== this.#plan.sourceDigest) {
        this.#event(id, "PLAN_CHANGED"); return "DENIED";
      }
      // Missing/unsupported real proof supervision must not become a positive probe.
      if (this.#plan.kind !== "boundary-probe") {
        this.#event(id, "BLOCKED", { reason: "QUALIFIED_ISABELLE_SUPERVISOR_UNAVAILABLE" });
        return "BLOCKED";
      }
      if (process.platform !== "linux" || sandboxFileHash(this.#plan.isolationScript) !== this.#plan.digest ||
          sandboxFileHash(this.#plan.probeFile) !== this.#plan.sourceDigest) {
        this.#event(id, "BLOCKED", { reason: "PLAN_OR_PLATFORM_UNAVAILABLE" }); return "BLOCKED";
      }
      this.#db.prepare("UPDATE jobs SET state='SPENT' WHERE id=?").run(id);
      this.#db.prepare("INSERT INTO slot(id,job) VALUES(1,?)").run(id);
      this.#event(id, "ENTRY_AUTHORIZED_SPENT", { digest: row.digest, expires: row.expires });
      return "AUTHORIZED";
    });
    if (admission !== "AUTHORIZED") return { status: admission, rootStarts: 0 };
    this.#active = true;
    // This live continuation is not stored/returned. It is lost on any crash.
    let child: ReturnType<typeof spawn> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    try {
      const work = fs.mkdtempSync(path.join(this.#root, "probe-"));
      const stagedScript = path.join(work, "launch.sh"), stagedProbe = path.join(work, "probe.cjs");
      fs.copyFileSync(this.#plan.isolationScript, stagedScript);
      fs.copyFileSync(this.#plan.probeFile, stagedProbe);
      if (sandboxFileHash(stagedScript) !== this.#plan.digest ||
          sandboxFileHash(stagedProbe) !== this.#plan.sourceDigest) throw Error("staging_changed");
      fs.chmodSync(stagedScript, 0o400);
      // Writable canary permissions ensure the probe observes the read-only
      // mount (EROFS), not an unrelated DAC permission denial.
      fs.chmodSync(stagedProbe, 0o644);
      const result = await new Promise<{ code: number | null; output: string; timedOut: boolean }>((resolve, reject) => {
        let output = "", overflow = false, timedOut = false;
        child = spawn("/usr/bin/unshare", [
          "--user", "--map-root-user", "--mount", "--net", "--pid", "--fork", "--kill-child",
          "/bin/sh", stagedScript, work, stagedProbe, process.execPath,
        ], {
          env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8",
            GP_PARENT_MOUNT_NS: fs.readlinkSync("/proc/self/ns/mnt"),
            GP_PARENT_NET_NS: fs.readlinkSync("/proc/self/ns/net") },
          stdio: ["ignore", "pipe", "pipe"], detached: true,
        });
        const stop = () => {
          if (child?.pid) { try { process.kill(-child.pid, "SIGKILL"); } catch { /* already exited */ } }
        };
        for (const stream of [child.stdout, child.stderr]) stream?.on("data", (data: Buffer) => {
          if (Buffer.byteLength(output) + data.length > 65536) { overflow = true; stop(); }
          else output += data.toString("utf8");
        });
        child.once("error", reject);
        child.once("close", code => resolve({ code: overflow ? 125 : code, output, timedOut }));
        timer = setTimeout(() => { timedOut = true; stop(); }, 10_000);
      });
      settled = true;
      fs.writeFileSync(path.join(work, "worker.log"), result.output, { mode: 0o600 });
      const marker = result.output.split("\n").find(line => line.startsWith('{"schema":"gp.boundary-probe.v1"'));
      const probe = marker ? JSON.parse(marker) : null;
      const passed = result.code === 0 && !result.timedOut &&
        probe?.privateHostHidden === true && probe?.networkDenied === true && probe?.sourceReadOnly === true;
      this.#transaction(() => {
        this.#db.prepare("UPDATE jobs SET state=? WHERE id=?").run(passed ? "COMPONENT_PASS" : "FAILED", id);
        this.#event(id, passed ? "COMPONENT_PASS" : "FAILED", {
          evidenceClass: "BOUNDARY_PROBE_NOT_ISABELLE",
          exitCode: result.code, timedOut: result.timedOut,
          outputDigest: sandboxHash(result.output), probe,
          logReference: `${path.basename(work)}/worker.log`,
        });
      });
      return { status: passed ? "COMPONENT_PASS" : "FAILED", rootStarts: marker ? 1 : null,
        kernelChecked: false, selectedProfileComplete: false, probe };
    } catch {
      // A child may have started: preserve spend and uncertainty, never retry.
      this.#transaction(() => {
        this.#db.prepare("UPDATE jobs SET state='UNKNOWN' WHERE id=?").run(id);
        this.#event(id, "UNKNOWN");
      });
      return { status: "UNKNOWN", rootStarts: null };
    } finally {
      if (timer) clearTimeout(timer);
      try {
        if (settled) this.#transaction(() => { this.#db.prepare("DELETE FROM slot WHERE job=?").run(id); });
      } finally { this.#active = false; }
    }
  }
}
