import { constants, promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { pool } from "@workspace/db";
import { airStorageMode, localRoot, readRetainedAirUpload, readAirCalculation, validateAirDraft } from "../src/services/airMonitoringUploads.js";
import { canonicalEvidenceJson } from "../src/services/evidencePackageIntegrity.js";

const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
const checkpointSchema = z.object({
  schema: z.literal("gp-air-restart-baseline/v1"), projectId: z.number().int().positive(),
  uploadId: z.string().uuid(), sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  calculationSha256: z.string().regex(/^[a-f0-9]{64}$/), storageRootScope: z.string().regex(/^[a-f0-9]{64}$/),
  capturedAt: z.string().datetime(), platform: z.string(), arch: z.string(), processId: z.number().int().positive(),
}).strict();

async function readCheckpoint(filename: string) {
  const handle = await fs.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 8192) throw new Error("Invalid checkpoint file.");
    const bytes = Buffer.alloc(stat.size);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    if (bytesRead !== bytes.length) throw new Error("Incomplete checkpoint.");
    return checkpointSchema.parse(JSON.parse(bytes.toString("utf8")));
  } finally { await handle.close(); }
}
export async function checkAirRestart(args: string[]) {
  if (!args.length || args.includes("--help")) {
    process.stdout.write("Read-only native storage check; does NOT stop/restart the Hub or reboot the Mac.\nCapture a retained upload before an approved restart:\n  --capture --project-id=N --upload-id=UUID --checkpoint=/persistent/private/baseline.json\nAfterward, in a fresh process with the SAME installation configuration:\n  --verify --checkpoint=/persistent/private/baseline.json\nBaseline creation is exclusive (0600). Neither command deletes or modifies uploads/calculations.\n");
    return;
  }
  const flags = new Map<string, string>();
  for (const arg of args.filter(a => a !== "--")) {
    const match = /^--(project-id|upload-id|checkpoint)=(.+)$/.exec(arg);
    const name = match?.[1] ?? (arg === "--capture" ? "capture" : arg === "--verify" ? "verify" : "");
    if (!name || flags.has(name)) throw new Error("Invalid or duplicate restart-check argument.");
    flags.set(name, match?.[2] ?? "true");
  }
  if (flags.has("capture") === flags.has("verify") || !flags.get("checkpoint")) throw new Error("Select capture or verify and an explicit private checkpoint path.");
  if (airStorageMode() !== "hub-local") throw new Error("Native restart checking requires the installation's existing local identity/storage mode. Hosted storage is not substituted.");
  let baseline: z.infer<typeof checkpointSchema> | undefined;
  let projectId: number, uploadId: string;
  if (flags.has("verify")) {
    if (flags.has("project-id") || flags.has("upload-id")) throw new Error("Verification uses only the retained baseline's scope.");
    baseline = await readCheckpoint(flags.get("checkpoint")!);
    projectId = baseline.projectId; uploadId = baseline.uploadId;
  } else {
    projectId = z.coerce.number().int().positive().parse(flags.get("project-id"));
    uploadId = z.string().uuid().parse(flags.get("upload-id"));
  }
  const source = await readRetainedAirUpload(projectId, uploadId);
  const sourceSha256 = digest(source.bytes);
  const calculation = await readAirCalculation(projectId, uploadId);
  const validated = validateAirDraft(calculation.draftJson, sourceSha256);
  const calculationSha256 = digest(canonicalEvidenceJson(validated));
  const storageRootScope = digest(localRoot());
  if (!baseline) {
    const checkpoint = checkpointSchema.parse({ schema: "gp-air-restart-baseline/v1", projectId, uploadId,
      sourceSha256, calculationSha256, storageRootScope, capturedAt: new Date().toISOString(),
      platform: process.platform, arch: process.arch, processId: process.pid });
    const handle = await fs.open(flags.get("checkpoint")!, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(JSON.stringify(checkpoint, null, 2)); await handle.sync(); } finally { await handle.close(); }
    process.stdout.write(`${JSON.stringify({ status: "baseline-retained", ...checkpoint, signatureVerified: false,
      managedHubRestartWitnessed: false, operatingSystemRebootWitnessed: false }, null, 2)}\n`);
  } else {
    const checks = { sourceBytesMatch: baseline.sourceSha256 === sourceSha256,
      calculationMatches: baseline.calculationSha256 === calculationSha256,
      storageRootMatches: baseline.storageRootScope === storageRootScope,
      platformMatches: baseline.platform === process.platform && baseline.arch === process.arch };
    const pass = Object.values(checks).every(Boolean);
    process.stdout.write(`${JSON.stringify({ schema: "gp-air-restart-readback/v1", status: pass ? "readback-verified" : "readback-failed",
      projectId, uploadId, checkedAt: new Date().toISOString(), baselineCapturedAt: baseline.capturedAt,
      platform: process.platform, arch: process.arch, baselineProcessId: baseline.processId, processId: process.pid,
      differentProcessIdObserved: baseline.processId !== process.pid, checks, signatureVerified: false,
      managedHubRestartWitnessed: false, operatingSystemRebootWitnessed: false,
      limitation: "Exact byte/calculation readback only. Witness the authorized Hub restart/reboot separately; this command performs neither. Unapproved calculations remain unapproved." }, null, 2)}\n`);
    if (!pass) process.exitCode = 2;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkAirRestart(process.argv.slice(2)).catch(() => {
    process.stderr.write("Native air-monitoring readback was not confirmed. Check the installation mode, scope, file integrity and checkpoint; no uploads were changed.\n");
    process.exitCode = 1;
  }).finally(async () => { await pool.end(); });
}
