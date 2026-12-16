import { dialog, app } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { assessmentCurriculumStatus } from "./assessment-curriculum";
type CorpusAccess = { validate: (raw: unknown) => Promise<{ train: string; valid: string; corpusSha256: string }>; workRoot: string };

export type TrainingKind = "plan" | "model" | "corpus" | "approval" | "evaluation" | "key";
export type TrainingStatus = {
  phase: "idle" | "ready" | "running" | "completed" | "failed" | "cancelled";
  selected: Record<TrainingKind, string>;
  plan?: { preparationId: string; disciplineId: string; modelId: string; modelRef: string };
  message: string;
  progress: { iteration?: number; loss?: number };
  receiptPath?: string;
  requiredAssessmentPack?: ReturnType<typeof assessmentCurriculumStatus>;
};

const emptySelected = (): Record<TrainingKind, string> => ({
  plan: "", model: "", corpus: "", approval: "", evaluation: "", key: "",
});
let selected = emptySelected();
let selectedLabels = emptySelected();
let planData: any;
let child: ChildProcess | undefined;
let jobActive = false;
let cancelRequested = false;
let killTimer: NodeJS.Timeout | undefined;
let status: TrainingStatus = { phase: "idle", selected: selectedLabels, message: "", progress: {} };

const sha256 = (bytes: Buffer | string) => crypto.createHash("sha256").update(bytes).digest("hex");
function assertRegular(value: string, label: string): void {
  const st = fs.lstatSync(value);
  if (st.isSymbolicLink() || !st.isFile() && !st.isDirectory()) throw new Error(`${label} must not be a symlink`);
}
async function hashFile(file: string, hash: ReturnType<typeof crypto.createHash>): Promise<void> {
  for await (const chunk of fs.createReadStream(file)) {
    if (cancelRequested) throw new Error("Stopped");
    hash.update(chunk);
  }
}
async function hashAsset(root: string): Promise<string> {
  assertRegular(root, "asset");
  const hash = crypto.createHash("sha256");
  const walk = async (p: string): Promise<void> => {
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) throw new Error("symbolic links are not permitted");
    if (st.isDirectory()) for (const n of fs.readdirSync(p).sort()) await walk(path.join(p, n));
    else {
      hash.update(`${path.relative(root, p)}\0${st.size}\0`);
      await hashFile(p, hash);
    }
  };
  if (fs.statSync(root).isFile()) await hashFile(root, hash);
  else await walk(root);
  return hash.digest("hex");
}
async function hashCorpus(root: string): Promise<string> {
  assertRegular(root, "corpus");
  if (!fs.statSync(root).isDirectory()) throw new Error("Corpus must be a folder");
  const hash = crypto.createHash("sha256");
  for (const name of ["train.jsonl", "valid.jsonl"]) {
    const file = path.join(root, name), st = fs.lstatSync(file);
    if (st.isSymbolicLink() || !st.isFile()) throw new Error(`Corpus is missing ${name}`);
    hash.update(`${name}\0${st.size}\0`);
    await hashFile(file, hash);
  }
  return hash.digest("hex");
}
function fingerprint(keyPath: string): string {
  const key = crypto.createPublicKey(fs.readFileSync(keyPath, "utf8"));
  return `sha256:${sha256(key.export({ type: "spki", format: "der" }))}`;
}
function ticketPayload(ticket: string): any {
  try {
    const encoded = ticket.split(".")[0];
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch { throw new Error("Plan ticket payload is invalid"); }
}
function bundledManifest(): any {
  return JSON.parse(fs.readFileSync(path.join(trainingRoot(), "artifacts/api-server/src/data/sovereign-package-manifest.json"), "utf8"));
}
function trainingRoot(): string {
  return app.isPackaged ? path.join(process.resourcesPath, "training") : path.join(__dirname, "training");
}
export function validatePlan(raw: unknown): { plan: any; modelRef: string } {
  if (!raw || typeof raw !== "object") throw new Error("Plan must be a JSON object");
  const p = raw as any;
  const r = p.preparation?.request;
  if (!p.preparation || p.preparation.trainingMode !== "lora" || !r) throw new Error("Only LoRA preparation plans are supported");
  if ((p.preparation.state ?? p.preparation.status) !== "READY_TO_EXECUTE") throw new Error("Preparation is not READY_TO_EXECUTE");
  if (p.preparation.mode !== "offline" || r.mode !== "offline" || r.trainingMode !== "lora") throw new Error("Actual LoRA requires an offline plan");
  if (typeof p.preparation.id !== "string" || !p.preparation.id) throw new Error("Preparation id is missing");
  for (const k of ["disciplineId", "modelId", "regulationPackIds", "guidanceIds", "modelSha256", "sourceScopeDigest", "planTicket", "receiptKeyFingerprint", "corpusApproval", "evaluation", "targetId"]) {
    if (r[k] === undefined) throw new Error(`Plan request missing ${k}`);
  }
  if (r.corpusApproval.approved !== true || r.evaluation.passed !== true) throw new Error("Plan corpus approval and evaluation gates must pass");
  if (r.disciplineId !== p.preparation.disciplineId || r.modelId !== p.preparation.modelId) throw new Error("Plan identities disagree");
  if (!Array.isArray(r.regulationPackIds) || !r.regulationPackIds.length || !Array.isArray(r.guidanceIds) || !r.guidanceIds.length) throw new Error("Plan source scope is missing");
  if (!/^[a-f0-9]{64}$/i.test(r.modelSha256) || !/^[a-f0-9]{64}$/i.test(r.corpusApproval.corpusSha256) || !/^[a-f0-9]{64}$/i.test(r.corpusApproval.metadataSha256) || !/^[a-f0-9]{64}$/i.test(r.evaluation.metadataSha256)) throw new Error("Plan asset digests are invalid");
  if (typeof r.planTicket !== "string" || typeof r.receiptKeyFingerprint !== "string") throw new Error("Plan ticket is invalid");
  const ticketClaims = ticketPayload(r.planTicket);
  if (ticketClaims.preparationId !== p.preparation.id || ticketClaims.disciplineId !== r.disciplineId || ticketClaims.modelId !== r.modelId
    || ticketClaims.mode !== "offline" || ticketClaims.trainingMode !== "lora" || ticketClaims.targetId !== r.targetId
    || ticketClaims.expectedModelSha256 !== r.modelSha256 || ticketClaims.sourceScopeDigest !== r.sourceScopeDigest
    || ticketClaims.receiptKeyFingerprint !== r.receiptKeyFingerprint
    || ticketClaims.corpusSha256 !== r.corpusApproval.corpusSha256
    || ticketClaims.corpusMetadataSha256 !== r.corpusApproval.metadataSha256
    || ticketClaims.evaluationMetadataSha256 !== r.evaluation.metadataSha256) {
    throw new Error("Plan ticket payload does not match plan");
  }
  const manifest = bundledManifest();
  const discipline = manifest.disciplines?.find((d: any) => d.id === r.disciplineId);
  if (!discipline || r.regulationPackIds.some((id: string) => !discipline.regulationPackIds.includes(id))
    || r.guidanceIds.some((id: string) => !discipline.guidance.some((g: any) => g.id === id))) throw new Error("Plan sources are outside the selected discipline");
  const model = manifest.models?.find((m: any) => m.id === r.modelId && m.allowlisted === true);
  if (!model || model.training?.lora !== true) throw new Error("Model is not allowlisted for LoRA");
  if (r.model && r.model.modelRef && r.model.modelRef !== model.modelRef) throw new Error("Plan model reference mismatch");
  return { plan: p, modelRef: model.modelRef };
}
function setStatus(next: Partial<TrainingStatus>) { status = { ...status, ...next, selected: selectedLabels }; }
export function getTrainingStatus(): TrainingStatus {
  return JSON.parse(JSON.stringify({ ...status, requiredAssessmentPack: assessmentCurriculumStatus() }));
}

export async function selectTraining(kind: TrainingKind): Promise<TrainingStatus> {
  if (!["plan", "model", "corpus", "approval", "evaluation", "key"].includes(kind)) throw new Error("Invalid training input");
  if (jobActive) throw new Error("Stop the current job before changing inputs");
  const result = await dialog.showOpenDialog({ properties: kind === "corpus" || kind === "model" ? ["openFile", "openDirectory"] : ["openFile"] });
  if (result.canceled || !result.filePaths[0]) return getTrainingStatus();
  const chosen = result.filePaths[0]; assertRegular(chosen, kind);
  if (kind === "plan") {
    const loaded = JSON.parse(await fsp.readFile(chosen, "utf8"));
    const { plan, modelRef } = validatePlan(loaded);
    planData = loaded;
    selected = { ...selected, [kind]: chosen };
    selectedLabels = { ...selectedLabels, [kind]: path.basename(chosen) };
    setStatus({ phase: "ready", plan: { preparationId: plan.preparation.id, disciplineId: plan.preparation.request.disciplineId, modelId: plan.preparation.request.modelId, modelRef }, message: "Ready" });
  } else {
    selected = { ...selected, [kind]: chosen };
    selectedLabels = { ...selectedLabels, [kind]: path.basename(chosen) };
    setStatus({ phase: selected.plan ? "ready" : "idle" });
  }
  return getTrainingStatus();
}
export function startTraining(verifyHubPlan: (preparationId: string, ticket: string) => Promise<void>,
  governJob?: (effect: () => Promise<void>) => Promise<void>, corpusAccess?: CorpusAccess): TrainingStatus {
  if (process.platform !== "darwin" || process.arch !== "arm64") throw new Error("Native LoRA training is supported only on macOS arm64");
  if (!governJob) throw new Error("Governed training execution is required.");
  if (jobActive) throw new Error("Training is already running");
  if (!selected.plan || !selected.model || !selected.corpus || !selected.approval || !selected.evaluation || !selected.key) throw new Error("Select plan, model, corpus, approval, evaluation, and key");
  jobActive = true; cancelRequested = false;
  setStatus({ phase: "running", message: "Checking selected files", progress: {}, receiptPath: undefined });
  const execute = () => runTraining(verifyHubPlan, corpusAccess);
  void (governJob ? governJob(execute) : execute()).catch((error) => {
    setStatus({ phase: cancelRequested ? "cancelled" : "failed", message: cancelRequested ? "Stopped" : error instanceof Error ? error.message : "Training blocked" });
  }).finally(() => { jobActive = false; });
  return getTrainingStatus();
}
async function runTraining(verifyHubPlan: (preparationId: string, ticket: string) => Promise<void>, corpusAccess?: CorpusAccess): Promise<void> {
  const original = selected.corpus;
  let temporary: string | undefined;
  try {
    if (cancelRequested) throw new Error("Stopped before training input access.");
    if (fs.statSync(original).isFile()) {
      assertRegular(original, "encrypted corpus");
      if (!corpusAccess || fs.statSync(original).size > 5 * 1024 * 1024) throw new Error("Encrypted corpus resolver is unavailable or draft exceeds bounds.");
      const { plan } = validatePlan(JSON.parse(await fsp.readFile(selected.plan, "utf8")));
      await verifyHubPlan(plan.preparation.id, plan.preparation.request.planTicket);
      if (cancelRequested) throw new Error("Stopped before corpus materialization.");
      const corpus = await corpusAccess.validate(JSON.parse(await fsp.readFile(original, "utf8")));
      if (corpus.corpusSha256 !== plan.preparation.request.corpusApproval.corpusSha256) throw new Error("Encrypted corpus is not the exact corpus in the independently approved plan.");
      await fsp.mkdir(corpusAccess.workRoot, { recursive: true, mode: 0o700 });
      const workStat = await fsp.lstat(corpusAccess.workRoot);
      if (!workStat.isDirectory() || workStat.isSymbolicLink() || (workStat.mode & 0o077)) throw new Error("Training working directory must be private and regular.");
      temporary = await fsp.mkdtemp(path.join(corpusAccess.workRoot, "corpus-"));
      await fsp.chmod(temporary, 0o700);
      await fsp.writeFile(path.join(temporary, "train.jsonl"), corpus.train, { mode: 0o600, flag: "wx" });
      await fsp.writeFile(path.join(temporary, "valid.jsonl"), corpus.valid, { mode: 0o600, flag: "wx" });
      selected.corpus = temporary;
    }
    await runTrainingChecked(verifyHubPlan);
  } finally {
    selected.corpus = original;
    if (temporary) await fsp.rm(temporary, { recursive: true, force: true });
  }
}
/** Startup-only cleanup: never inspect/delete operator-selected original corpus folders. */
export async function recoverTrainingWorkingInputs(workRoot: string): Promise<number> {
  let stat;
  try { stat = await fsp.lstat(workRoot); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0; throw error; }
  const parent = await fsp.lstat(path.dirname(workRoot));
  if (!parent.isDirectory() || parent.isSymbolicLink()) throw new Error("Training recovery parent must not be a symlink.");
  if (!stat.isDirectory() || stat.isSymbolicLink() || (process.platform !== "win32" && (stat.mode & 0o077))) throw new Error("Private training recovery directory is unsafe.");
  let recovered = 0;
  for (const name of await fsp.readdir(workRoot)) {
    if (!/^corpus-[A-Za-z0-9]{6}$/.test(name)) throw new Error("Unexpected training recovery entry; preserve it for review.");
    const directory = path.join(workRoot, name), info = await fsp.lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || (process.platform !== "win32" && (info.mode & 0o077)) ||
      (process.getuid && info.uid !== process.getuid())) throw new Error("Unsafe training recovery entry.");
    if ((await fsp.readdir(directory)).some(file => !["train.jsonl", "valid.jsonl"].includes(file))) throw new Error("Unknown files in training recovery entry.");
    await fsp.rm(directory, { recursive: true, force: true });
    recovered++;
  }
  return recovered;
}
export function getTrainingGovernanceInput() {
  assertRegular(selected.plan, "training plan");
  if (fs.statSync(selected.plan).size > 2 * 1024 * 1024) throw new Error("Training plan exceeds bounds.");
  const raw = fs.readFileSync(selected.plan, "utf8"), { plan } = validatePlan(JSON.parse(raw)), r = plan.preparation.request;
  return { planSha256: sha256(raw), preparationId: plan.preparation.id, disciplineId: r.disciplineId, modelId: r.modelId,
    modelSha256: r.modelSha256, corpusSha256: r.corpusApproval.corpusSha256, approvalMetadataSha256: r.corpusApproval.metadataSha256,
    evaluationMetadataSha256: r.evaluation.metadataSha256, sourceScopeDigest: r.sourceScopeDigest, receiptKeyFingerprint: r.receiptKeyFingerprint };
}
async function runTrainingChecked(verifyHubPlan: (preparationId: string, ticket: string) => Promise<void>): Promise<void> {
  const { plan, modelRef } = validatePlan(JSON.parse(await fsp.readFile(selected.plan, "utf8")));
  const r = plan.preparation.request;
  // The Mac cannot verify the Hub's HMAC offline. Authenticate the exact
  // ticket against the operator-selected HTTPS Hub before reading a key or
  // starting a GPU job. A failed/unreachable Hub blocks execution.
  setStatus({ message: "Verifying the signed plan with Guardian Hub…" });
  await verifyHubPlan(plan.preparation.id, r.planTicket);
  if (cancelRequested) throw new Error("Stopped");
  setStatus({ message: "Checking approved files…" });
  if (await hashAsset(selected.model) !== r.modelSha256.toLowerCase()) throw new Error("Selected model hash does not match plan");
  if (cancelRequested) throw new Error("Stopped");
  const corpusHash = await hashCorpus(selected.corpus);
  if (corpusHash !== r.corpusApproval.corpusSha256.toLowerCase()) throw new Error("Selected corpus hash does not match approved plan");
  if (await hashAsset(selected.approval) !== r.corpusApproval.metadataSha256.toLowerCase()) throw new Error("Corpus approval metadata hash mismatch");
  if (await hashAsset(selected.evaluation) !== r.evaluation.metadataSha256.toLowerCase()) throw new Error("Evaluation metadata hash mismatch");
  if (fingerprint(selected.key) !== r.receiptKeyFingerprint) throw new Error("Receipt key fingerprint mismatch");
  const ticketClaims = ticketPayload(r.planTicket);
  if (ticketClaims.corpusSha256 !== r.corpusApproval.corpusSha256 || ticketClaims.corpusMetadataSha256 !== r.corpusApproval.metadataSha256 || ticketClaims.evaluationMetadataSha256 !== r.evaluation.metadataSha256) throw new Error("Plan ticket evidence does not match plan");
  const approval = JSON.parse(await fsp.readFile(selected.approval, "utf8"));
  const evaluation = JSON.parse(await fsp.readFile(selected.evaluation, "utf8"));
  const metadataMatches = (value: any, corpus: boolean) => {
    if (!value || typeof value !== "object") return false;
    const scope = value.sourceScopeDigest ?? value.scopeDigest;
    const corpusHash = value.corpusSha256 ?? value.trainingCorpusSha256;
    return scope === r.sourceScopeDigest && (!corpus || typeof corpusHash === "string" && corpusHash.toLowerCase() === r.corpusApproval.corpusSha256.toLowerCase());
  };
  if (!metadataMatches(approval, true) || !metadataMatches(evaluation, false)) throw new Error("Evidence metadata is not bound to the approved scope");
  if (cancelRequested) throw new Error("Stopped");
  const manifest = bundledManifest();
  const discipline = manifest.disciplines?.find((d: any) => d.id === r.disciplineId);
  if (!discipline || !manifest.models?.some((m: any) => m.id === r.modelId) || !Array.isArray(r.regulationPackIds) || !Array.isArray(r.guidanceIds)) throw new Error("Plan catalog references are invalid");
  const job = crypto.randomUUID(), root = path.join(os.homedir(), ".lsoa", "training", job);
  await fsp.mkdir(root, { recursive: true, mode: 0o700 });
  const script = path.join(trainingRoot(), "scripts/offline/prepare-discipline-model.sh");
  const output = path.join(root, "receipt.json");
  setStatus({ message: "Training on this Mac" });
  const args = ["--preparation-id", plan.preparation.id, "--discipline", r.disciplineId, "--model-id", r.modelId, "--model", modelRef, "--mode", "offline", "--training-mode", "lora", "--model-path", selected.model, "--model-sha256", r.modelSha256, "--lora-data", selected.corpus, "--approved-corpus-metadata", selected.approval, "--evaluation-metadata", selected.evaluation, "--expected-corpus-sha256", r.corpusApproval.corpusSha256, "--corpus-metadata-sha256", r.corpusApproval.metadataSha256, "--evaluation-metadata-sha256", r.evaluation.metadataSha256, "--output", output, "--plan-ticket-stdin", "--receipt-signing-key", selected.key];
  for (const id of r.regulationPackIds) { if (!manifest.regulationPacks?.some((x: any) => x.id === id)) throw new Error(`Unknown regulation pack ${id}`); args.push("--regulation-pack", id); }
  for (const id of r.guidanceIds) { if (!discipline.guidance?.some((x: any) => x.id === id)) throw new Error(`Unknown guidance ${id}`); args.push("--guidance-id", id); }
  const runtimePath = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
  if (cancelRequested) throw new Error("Stopped");
  let exitCode: number | null = null;
  let spawnError: Error | undefined;
  try {
    child = spawn("/bin/bash", [script, ...args], { shell: false, detached: true, env: { PATH: runtimePath, HOME: os.homedir(), TMPDIR: root, LC_ALL: "C", GP_STRICT_OFFLINE: "1" }, stdio: ["pipe", "pipe", "pipe"] });
    child.once("error", (error) => { spawnError = error; });
    child.stdin?.on("error", () => { /* early worker exit can close stdin */ });
    child.stdin?.end(`${r.planTicket}\n`);
    const consume = (buf: Buffer) => { const text = buf.toString(); const it = text.match(/(?:iter|iteration)[ =:]+(\d+)/i)?.[1]; const loss = text.match(/loss[ =:]+([0-9.]+)/i)?.[1]; if (it || loss) setStatus({ progress: { iteration: it ? Number(it) : status.progress.iteration, loss: loss ? Number(loss) : status.progress.loss } }); };
    child.stdout?.on("data", consume); child.stderr?.on("data", consume);
    exitCode = await new Promise<number | null>((resolve) => child!.once("close", (code) => resolve(code)));
  } finally {
    child = undefined;
    if (killTimer) clearTimeout(killTimer);
    killTimer = undefined;
  }
  if (cancelRequested) { setStatus({ phase: "cancelled", message: "Cancelled" }); return; }
  if (spawnError) throw spawnError;
  if (exitCode !== 0) { setStatus({ phase: "failed", message: `Training exited with code ${exitCode}. Check local Node, Python, and MLX-LM installation and the approved plan inputs.` }); return; }
  try {
    const receipt = JSON.parse(await fsp.readFile(output, "utf8"));
    if (receipt.preparationId !== plan.preparation.id || receipt.state !== "TRAINED") throw new Error("Receipt preparation or state mismatch");
    setStatus({ phase: "completed", message: "Completed", receiptPath: output });
  } catch (e) { setStatus({ phase: "failed", message: e instanceof Error ? e.message : "Training failed" }); }
}
export function cancelTraining(): TrainingStatus {
  if (jobActive) {
    cancelRequested = true;
    setStatus({ message: "Stopping local job…" });
    stopChild();
  }
  return getTrainingStatus();
}
function stopChild(): void {
  if (!child?.pid) return;
  const pid = child.pid;
  try { process.kill(-pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
  if (!killTimer) killTimer = setTimeout(() => {
    try { process.kill(-pid, "SIGKILL"); } catch { /* process already exited */ }
  }, 5000);
}
export async function stopTrainingOnExit(): Promise<void> {
  if (!jobActive) return;
  cancelTraining();
  const until = Date.now() + 6500;
  while (jobActive && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 100));
  if (child?.pid) try { process.kill(-child.pid, "SIGKILL"); } catch { /* already exited */ }
}