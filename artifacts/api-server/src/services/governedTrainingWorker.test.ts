/**
 * These tests exercise admission mechanics only. They do not run MLX or claim
 * that the fixture represents model training.
 */
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  productionWorkerDependencies,
  runOneGovernedTrainingCycle,
  workerEligible,
  type WorkerChild,
  type WorkerDependencies,
} from "./governedTrainingWorker.js";
import { canonicalTargetReceiptBytes, SANDBOX_POLICY_HASH } from "./governedTrainingTargetReceipt.js";

const enabled = { GOVERNED_TRAINING_WORKER: "1", GOVERNED_TRAINING_TARGET_ID: "target-a" };

describe("governed training worker admission", () => {
  it("is disabled unless the opt-in value is exactly 1", async () => {
    for (const value of [undefined, "", "true", "yes", "0"]) {
      await expect(workerEligible({ env: { ...enabled, GOVERNED_TRAINING_WORKER: value }, platform: "darwin", arch: "arm64", capabilityProbe: async () => true })).resolves.toBe(false);
    }
    await expect(workerEligible({ env: enabled, platform: "darwin", arch: "arm64", capabilityProbe: async () => true })).resolves.toBe(true);
  });
  it("refuses wrong host architecture before probing", async () => {
    const probe = vi.fn(async () => true);
    await expect(workerEligible({ env: enabled, platform: "linux", arch: "arm64", capabilityProbe: probe })).resolves.toBe(false);
    await expect(workerEligible({ env: enabled, platform: "darwin", arch: "x64", capabilityProbe: probe })).resolves.toBe(false);
    expect(probe).not.toHaveBeenCalled();
  });
  it("requires a successful fixed capability probe", async () => {
    await expect(workerEligible({ env: enabled, platform: "darwin", arch: "arm64", capabilityProbe: async () => false })).resolves.toBe(false);
  });
});

const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

/**
 * This fixture only proves coordinator mechanics. Its child writes no model
 * artifact and must never be described as MLX training.
 */
function orchestrationFixture(options: {
  keyed?: boolean;
  objectMismatch?: boolean;
  loseAt?: "upload" | "tcr" | "publish";
  existingTcr?: boolean;
  adapterFailure?: Error;
  corpusTamper?: boolean;
  stageTamper?: boolean;
  measureFailure?: Error;
  exitCode?: number;
  termination?: "overflow" | "cancel" | "timeout" | "lease";
} = {}) {
  const calls: string[] = [];
  let persistedTcrs = options.existingTcr ? 1 : 0;
  const source = Buffer.from('{"text":"custodied fixture"}\n');
  const sourceHash = digest(source);
  const manifestHash = "a".repeat(64), mlxHash = "b".repeat(64), sandboxHash = "c".repeat(64);
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const payload = {
    schema: "governed-training.target-capability.v1" as const,
    targetId: "target-a",
    challengeHash: "d".repeat(64),
    platform: "macos" as const,
    architecture: "aarch64" as const,
    mlxPath: "/usr/local/bin/mlx-lora-train",
    mlxVersion: "fixture-not-mlx",
    mlxSha256: mlxHash,
    sandboxPath: "/usr/bin/sandbox-exec",
    sandboxSha256: sandboxHash,
    sandboxPolicySha256: SANDBOX_POLICY_HASH,
    noEgress: true as const,
    issuedAt: new Date(Date.now() - 1_000).toISOString(),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    receiptVersion: 1,
  };
  const canonicalBytes = canonicalTargetReceiptBytes(payload);
  const job = {
    job_id: "job-1", target_id: "target-a", candidate_id: "candidate-1", corpus_id: "11111111-1111-4111-8111-111111111111",
    state: "queued", request_snapshot: { targetId: "target-a", targetReceiptHash: "receipt-hash", mlxReceiptHash: mlxHash, sandboxPolicyHash: SANDBOX_POLICY_HASH },
    request_hash: "e".repeat(64), corpus_manifest_hash: manifestHash, corpus_source_hash: sourceHash,
    transformation_id: "fixture-jsonl", transformation_version: "1", hyperparameters_hash: "f".repeat(64), base_model_hash: "1".repeat(64),
  };
  let state = "queued";
  let stagedDatasetHash = "", stagedAdapterHash = "";
  const query = vi.fn(async (sql: string, values?: any[]): Promise<{ rows: any[] }> => {
    if (sql.includes("lease_expires_at < now()")) { calls.push("recover"); return { rows: [] }; }
    if (sql.includes("FROM governed_training_jobs") && sql.includes("state='queued'")) { calls.push("claim-select"); return { rows: state === "queued" ? [job] : [] }; }
    if (sql.includes("started_at=now()")) { calls.push("claim"); state = "running"; return { rows: [{ job_id: job.job_id }] }; }
    if (sql.includes("FROM governed_training_target_capability_receipts")) {
      calls.push("receipt");
      return { rows: [{ payload, canonical_bytes: canonicalBytes.toString("base64"), signature: sign(null, canonicalBytes, privateKey).toString("base64"), public_key_pem: publicKey.export({ type: "spki", format: "pem" }).toString(), receipt_hash: "receipt-hash" }] };
    }
    if (sql.includes("FROM cbs_corpus_profiles")) {
      calls.push("corpus-row");
      return { rows: [{ candidate_status: "approved-for-training", receipt_sha256: "receipt", content_type: "application/x-ndjson", manifest_json: { custody: "cbs-approved-corpus", corpus: { manifestSha256: manifestHash, sourceSha256: sourceHash } } }] };
    }
    if (sql.includes("SELECT cancel_requested")) return { rows: [{ cancel_requested: false }] };
    if (sql.includes("SET lease_expires_at") && sql.includes("RETURNING cancel_requested"))
      return { rows: options.termination === "lease" ? [] : [{ cancel_requested: options.termination === "cancel" }] };
    if (sql.includes("SET staged_train_hash")) { calls.push("stage"); stagedDatasetHash = values?.[3]; return { rows: [{ job_id: job.job_id }] }; }
    if (sql.includes("SET lease_expires_at") && sql.includes("lease_owner=$3")) {
      calls.push("pre-upload-lease");
      return { rows: options.loseAt === "upload" ? [] : [{ job_id: job.job_id }] };
    }
    if (sql.includes("SET state='succeeded'")) { calls.push("succeed"); state = "succeeded"; stagedAdapterHash = values?.[3]; return { rows: [{ job_id: job.job_id }] }; }
    if (sql.includes("FROM governed_training_jobs WHERE job_id=$1 FOR UPDATE")) {
      calls.push("pre-tcr-lease");
      return { rows: options.loseAt === "tcr" ? [] : [{
        state: "succeeded", certification_state: "pending", lease_token: "lease-new", lease_owner: "target-a:99",
        lease_expires_at: new Date(Date.now() + 60_000), derived_dataset_hash: stagedDatasetHash, adapter_hash: stagedAdapterHash,
      }] };
    }
    if (sql.includes("SET tcr_serial")) {
      calls.push("publish-cert");
      return { rows: options.loseAt === "publish" ? [] : [{ job_id: job.job_id }] };
    }
    if (sql.includes("certification_state='failed'")) { calls.push("cert-failed"); return { rows: [] }; }
    if (sql.includes("failure_class=")) { calls.push("failed"); state = "failed"; return { rows: [] }; }
    return { rows: [] };
  });
  class FixtureChild extends EventEmitter {
    pid = 123;
    stdout = new PassThrough();
    stderr = new PassThrough();
    kill(signal?: NodeJS.Signals) {
      calls.push(`kill:${signal}`);
      if (!options.termination || signal === "SIGKILL") queueMicrotask(() => this.emit("exit", null));
      return true;
    }
  }
  let spawnCount = 0;
  const spawn = vi.fn(() => {
    const child = new FixtureChild();
    spawnCount++;
    if (!options.termination || (options.termination === "overflow" && spawnCount === 1))
      queueMicrotask(() => child.emit("exit", options.exitCode ?? 0));
    else if (options.termination === "overflow" && spawnCount === 2)
      queueMicrotask(() => child.stdout.write(Buffer.alloc(32_001)));
    return child as WorkerChild;
  });
  const save = vi.fn(async () => { calls.push("upload"); return { objectPath: "immutable/job-1", objectGeneration: "1" }; });
  const issue = vi.fn(async () => {
    calls.push("tcr");
    if (!persistedTcrs) persistedTcrs++;
    return { keyed: options.keyed ?? true, tcrTag: (options.keyed ?? true) ? "tag" : null, tcrSerial: 1 } as any;
  });
  const emit = vi.fn(async () => { calls.push("event"); });
  const files = new Map<string, Buffer>();
  const deps: WorkerDependencies = {
    ...productionWorkerDependencies,
    db: {
      query,
      transaction: async work => {
        const before = persistedTcrs;
        try { return await work(query); }
        catch (error) { persistedTcrs = before; throw error; }
      },
    },
    process: { pid: 99, spawn, killGroup: (child, signal) => { child.kill(signal); } },
    clock: options.termination ? {
      now: Date.now,
      setTimeout: ((fn: () => void, ms: number) => {
        if (ms === 5_000 || (options.termination === "timeout" && ms > 5_000)) queueMicrotask(fn);
        return { unref() {} } as any;
      }) as WorkerDependencies["clock"]["setTimeout"],
      clearTimeout: () => undefined,
      setInterval: ((fn: () => void) => {
        if (options.termination === "cancel" || options.termination === "lease") queueMicrotask(fn);
        return {} as any;
      }) as WorkerDependencies["clock"]["setInterval"],
      clearInterval: () => undefined,
    } : productionWorkerDependencies.clock,
    fs: {
      mkdir: async () => undefined,
      lstat: async () => ({
        isDirectory: () => true,
        isSymbolicLink: () => false,
        mode: 0o40700,
      }) as Awaited<ReturnType<WorkerDependencies["fs"]["lstat"]>>,
      mkdtemp: async () => "/private/tmp/gp-governed-training/job-fixture",
      realpath: async path => path,
      readFile: async path => {
        const value = Buffer.from(files.get(String(path)) ?? Buffer.alloc(0));
        return options.stageTamper ? Buffer.concat([value, Buffer.from("tamper")]) : value;
      },
      writeFile: async (path, bytes) => { files.set(String(path), Buffer.from(bytes as Uint8Array)); },
      rm: async () => undefined,
    } as WorkerDependencies["fs"],
    corpus: {
      verifiedBytes: async () => { calls.push("corpus-verify"); return options.corpusTamper ? Buffer.from("tamper") : source; },
      materialize: async () => { calls.push("materialize"); return "approved-corpus"; },
    },
    custody: {
      measureExecutable: async () => {
        calls.push("measure");
        if (options.measureFailure) throw options.measureFailure;
        return "measured";
      },
      readAdapter: async () => {
        calls.push("adapter");
        if (options.adapterFailure) throw options.adapterFailure;
        return Buffer.from("fixture adapter bytes, not a model");
      },
    },
    objectStore: {
      save,
      read: async () => options.objectMismatch ? Buffer.from("mismatch") : Buffer.from("fixture adapter bytes, not a model"),
    },
    tcr: { issueInTransaction: (_query, input) => issue(input) },
    events: { emit: emit as WorkerDependencies["events"]["emit"] },
    uuid: () => "lease-new",
  };
  return { deps, calls, save, issue, emit, spawn, persistedTcrs: () => persistedTcrs };
}

afterEach(async () => {
  await productionWorkerDependencies.fs.rm("/private/tmp/gp-governed-training", { recursive: true, force: true });
});

describe("governed training worker orchestration", () => {
  const platform = { env: enabled, platform: "darwin" as const, arch: "arm64", capabilityProbe: async () => true };

  it("orders custody, fixed execution, immutable persistence, keyed TCR, and event", async () => {
    const fixture = orchestrationFixture();
    await expect(runOneGovernedTrainingCycle("target-a", platform, fixture.deps)).resolves.toBe("processed");
    expect(fixture.calls).toEqual([
      "recover", "claim-select", "claim", "receipt", "measure", "measure", "corpus-row",
      "corpus-verify", "materialize", "stage", "measure", "measure", "adapter",
      "pre-upload-lease", "upload", "succeed", "pre-tcr-lease", "tcr", "publish-cert", "event",
    ]);
  });

  it.each(["upload", "tcr"] as const)("a stale lease before %s prevents later publication", async loseAt => {
    const fixture = orchestrationFixture({ loseAt });
    await runOneGovernedTrainingCycle("target-a", platform, fixture.deps);
    if (loseAt === "upload") expect(fixture.save).not.toHaveBeenCalled();
    expect(fixture.issue).not.toHaveBeenCalled();
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it("does not let a stale worker emit after losing the final lease CAS", async () => {
    const fixture = orchestrationFixture({ loseAt: "publish" });
    await runOneGovernedTrainingCycle("target-a", platform, fixture.deps);
    expect(fixture.issue).toHaveBeenCalledOnce();
    expect(fixture.persistedTcrs()).toBe(0);
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it("reuses an idempotent TCR to reconcile a still-pending job without minting another", async () => {
    const fixture = orchestrationFixture({ existingTcr: true });
    await runOneGovernedTrainingCycle("target-a", platform, fixture.deps);
    expect(fixture.issue).toHaveBeenCalledOnce();
    expect(fixture.persistedTcrs()).toBe(1);
    expect(fixture.calls).toContain("publish-cert");
    expect(fixture.emit).toHaveBeenCalledOnce();
  });

  it("leaves successful training uncertified when the TCR is unkeyed", async () => {
    const fixture = orchestrationFixture({ keyed: false });
    await runOneGovernedTrainingCycle("target-a", platform, fixture.deps);
    expect(fixture.calls).toContain("succeed");
    expect(fixture.calls).toContain("cert-failed");
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it.each([
    ["nonzero exit", { exitCode: 9 }],
    ["corpus tamper", { corpusTamper: true }],
    ["staged corpus tamper", { stageTamper: true }],
    ["executable hash drift", { measureFailure: new Error("executable_hash_drift") }],
    ["executable permission drift", { measureFailure: new Error("untrusted_executable") }],
    ["executable symlink drift", { measureFailure: new Error("untrusted_executable") }],
    ["output directory symlink replacement", { adapterFailure: new Error("output_symlink") }],
    ["output path escape", { adapterFailure: new Error("output_path_escape") }],
    ["unexpected extra output", { adapterFailure: new Error("unexpected_adapter_artifact") }],
    ["hardlinked output", { adapterFailure: new Error("invalid_adapter_artifact") }],
    ["oversize output", { adapterFailure: new Error("invalid_adapter_artifact") }],
    ["immutable object reread mismatch", { objectMismatch: true }],
  ] as const)("emits no certification event on %s", async (_name, options) => {
    const fixture = orchestrationFixture(options);
    await runOneGovernedTrainingCycle("target-a", platform, fixture.deps);
    expect(fixture.emit).not.toHaveBeenCalled();
  });

  it.each(["overflow", "cancel", "timeout", "lease"] as const)("terminates, escalates, awaits exit, and emits no event on %s", async termination => {
    const fixture = orchestrationFixture({ termination });
    await runOneGovernedTrainingCycle("target-a", platform, fixture.deps);
    expect(fixture.calls).toContain("kill:SIGTERM");
    expect(fixture.calls).toContain("kill:SIGKILL");
    expect(fixture.calls.indexOf("kill:SIGTERM")).toBeLessThan(fixture.calls.indexOf("kill:SIGKILL"));
    expect(fixture.emit).not.toHaveBeenCalled();
    if (termination !== "overflow") {
      expect(fixture.spawn).toHaveBeenCalledOnce();
      expect(fixture.issue).not.toHaveBeenCalled();
    }
  });
});