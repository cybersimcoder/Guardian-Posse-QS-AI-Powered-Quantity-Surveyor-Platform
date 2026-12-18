import { dialog, safeStorage, type IpcMainInvokeEvent } from "electron";
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { LOCAL_MODEL_ACTION, SkillGovernance, type ApprovalRequest } from "./skill-governance";

const CHANNELS: Record<string, string> = {
  "agent:jacob:identity": "agent.configuration", "agent:jacob:receive": "agent.connection",
  "agent:nucleus:configure": "agent.configuration", "agent:nucleus:connect": "agent.connection",
  "agent:nucleus:point-text": "nucleus.stage", "agent:nucleus:point-file": "nucleus.stage",
  "agent:nucleus:run": "nucleus.execute", "agent:nucleus:view": "navigation.open",
  "agent:hub:open-dashboard": "navigation.open",
  "training:select": "training.select", "agent:evidence:export": "evidence.export",
  "agent:hub:config": "agent.configuration", "agent:hub:connect": "agent.connection",
  "agent:hub:disconnect": "agent.connection", "agent:spiderclaw:enroll": "agent.enrollment",
  "agent:spiderclaw:pair-reader": "agent.enrollment", "agent:spiderclaw:unpair-reader": "agent.enrollment",
  "agent:spiderclaw:pair-remote-reader": "agent.enrollment", "agent:spiderclaw:revoke-remote-readers": "agent.enrollment",
  "agent:spiderclaw:recovery-prepare": "agent.enrollment", "agent:spiderclaw:recovery-finish": "agent.enrollment",
  "agent:pis:setup-code": "agent.enrollment", "agent:pis:sign-in": "agent.connection",
  "agent:pis:sign-out": "agent.connection", "agent:pis:roster": "agent.connection",
  "agent:overwatch:watch:set": "agent.configuration", "agent:overwatch:peer-refresh": "agent.connection",
  "agent:overwatch:spiderclaw-latest": "agent.connection",
};
const READS = new Set(["app:info", "agent:status", "agent:config", "agent:hub:pending-setup", "agent:hub:preflight", "agent:evidence", "agent:evidence:verify",
  "agent:nucleus:status", "training:status", "agent:overwatch:catalog", "agent:overwatch:skill",
  "agent:overwatch:scan", "agent:overwatch:watch:status", "training:cancel", "training:start", "agent:chat", "agent:spiderclaw:recovery-status"]);
// Picker reads happen first; main delegates the exact approved UTF-8 bytes to runtime.run before staging.
const DELEGATED = new Set(["agent:nucleus:point-file", "agent:recruiting:list", "agent:recruiting:run",
  "agent:chat-files:select", "agent:chat-files:remove",
  "agent:spreadsheet:select", "agent:spreadsheet:ask", "agent:spreadsheet:watch",
  "agent:spreadsheet:status", "agent:spreadsheet:clear", "agent:skill-key:reseal", "agent:deps:setup"]);
const SECRET_CHANNELS = new Set(["agent:pis:sign-in", "agent:pis:sign-out", "agent:pis:setup-code", "agent:pis:roster",
  "agent:spiderclaw:pair-remote-reader", "agent:spiderclaw:revoke-remote-readers",
  "agent:spiderclaw:pair-reader", "agent:spiderclaw:unpair-reader", "agent:spiderclaw:enroll", "agent:hub:config", "training:select",
  "agent:spiderclaw:recovery-prepare", "agent:spiderclaw:recovery-finish",
  "agent:overwatch:hub-health", "agent:overwatch:spiderclaw-latest"]);

async function consent(id: string, request?: ApprovalRequest): Promise<"retain" | "hash-only" | "deny"> {
  if (request?.connectorReview) {
    const result = await dialog.showMessageBox({
      type: "question", title: "Jacob · Local Machine Governor", message: `Approve ${id} once?`,
      detail: `${request.connectorReview}\n\nRequest: ${request.actionId}\nConsent expires after two minutes. The local ledger records hashes and outcome metadata only. No automatic retry.`,
      buttons: ["Deny", "Approve once"], defaultId: 0, cancelId: 0,
    });
    return result.response === 1 ? "hash-only" : "deny";
  }
  if (id === LOCAL_MODEL_ACTION && request?.scope) {
    const { endpoint, model } = request.scope;
    const result = await dialog.showMessageBox({
      type: "question", title: "Jacob · Local Machine Governor", message: `Use ${model.name} for local inference?`,
      detail: `Ollama: ${endpoint}\nManifest SHA-256: ${model.digest}\nAction: ${request.actionId}\n\nOnly Jacob’s model selection changes. No inference runs, no other action is approved, and no model is downloaded. Consent applies once, for up to two minutes. The exact selection and outcome are logged locally.`,
      buttons: ["Deny", "Approve this selection"], defaultId: 0, cancelId: 0,
    });
    return result.response === 1 ? "hash-only" : "deny";
  }
  const response = await dialog.showMessageBox({
    type: "question", title: "Governed LSOA action", message: `Authorize ${id}?`,
    detail: `Request ${request?.actionId ?? "unknown"}\nSHA-256 ${request?.inputHash ?? "unknown"} · ${request?.byteCount ?? 0} bytes${id === "local.chat" && request?.scope
      ? `\n\nLocal inference only: ${request.scope.model.name} @ ${request.scope.endpoint}\nManifest SHA-256: ${request.scope.model.digest}\nThe answer cannot execute or authorize another action.` : ""}\n\nThis is installation-operator consent, not a verified personal identity. Optional replay inputs/results are encrypted and eligible for 24 hours, then removed when the app next checks custody. Enrollment/configuration/selected-key details are hash-only. No raw-input cloud relay. Model training still requires its independently approved plan.`,
    buttons: ["Deny", "Authorize, hashes only", "Authorize + encrypted retention"],
    defaultId: 0, cancelId: 0,
  });
  return response.response === 2 ? "retain" : response.response === 1 ? "hash-only" : "deny";
}
export async function confirmControl(message: string) {
  const result = await dialog.showMessageBox({ type: "question", title: "LSOA management", message,
    detail: "Changes are recorded in the local authenticated ledger. Stopping does not prove that an already-started effect was undone.",
    buttons: ["Cancel", "Confirm"], defaultId: 0, cancelId: 0 });
  if (result.response !== 1) throw new Error("Management change not authorized.");
}

export function createNativeSkillGovernance(root: () => string) {
  let keyPromise: Promise<Buffer> | undefined;
  async function protectedKey(): Promise<Buffer> {
    if (!safeStorage.isEncryptionAvailable() ||
      (process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text")) {
      throw new Error("OS-protected key storage is unavailable. Unlock your OS keychain or credential store and refresh. No governed execution or encrypted retention is permitted.");
    }
    if (!keyPromise) keyPromise = (async () => {
      const directory = root();
      await fs.mkdir(directory, { recursive: true, mode: 0o700 });
      const stat = await fs.lstat(directory);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Native key custody directory must be regular.");
      await fs.chmod(directory, 0o700);
      const file = path.join(directory, "skill-key.os-sealed");
      try {
        const key = crypto.randomBytes(32);
        const handle = await fs.open(file, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        try { await handle.writeFile(safeStorage.encryptString(key.toString("base64"))); await handle.sync(); }
        finally { await handle.close(); }
      } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
      const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const info = await handle.stat();
        if (!info.isFile() || info.size > 4096 || (process.platform !== "win32" && (info.mode & 0o077))) throw new Error("Native sealed key is not private/regular.");
        let decrypted: string;
        try {
          decrypted = safeStorage.decryptString(await handle.readFile());
        } catch {
          throw new Error("OS_SEALED_KEY_MISMATCH: This computer's Keychain key was sealed by an earlier or differently signed build of Jacob. Click \"Re-seal Keychain key\" in the Guardian Hub panel to back up the old key and seal a fresh one (your receipts and evidence stay intact).");
        }
        const key = Buffer.from(decrypted, "base64");
        if (key.length !== 32) throw new Error("Native key is invalid.");
        return key;
      } finally { await handle.close(); }
    })().catch(error => { keyPromise = undefined; throw error; });
    return keyPromise;
  }

  async function resealProtectedKey(): Promise<{ resealed: true; backupName: string | null }> {
    if (!safeStorage.isEncryptionAvailable() ||
      (process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text")) {
      throw new Error("OS-protected key storage is unavailable. Unlock your OS keychain or credential store first.");
    }
    const result = await dialog.showMessageBox({
      type: "question",
      title: "Jacob · Re-seal Keychain key",
      message: "Back up the old sealed key and create a fresh Keychain key for this signed build?",
      detail: "After upgrading from an unsigned or earlier build, macOS/OS Keychain isolates the previous app signature from the new signed app. Your existing ~/.lsoa/skill-key.os-sealed file will be renamed to a timestamped backup (never deleted), your receipts and local-seal.key remain untouched, and a fresh key will be sealed under this signed app.",
      buttons: ["Cancel", "Back up & re-seal key"],
      defaultId: 0,
      cancelId: 0,
    });
    if (result.response !== 1) throw new Error("Keychain re-seal cancelled.");
    const directory = root();
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const dirStat = await fs.lstat(directory);
    if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) throw new Error("Native key custody directory must be regular.");
    const file = path.join(directory, "skill-key.os-sealed");
    let backupName: string | null = null;
    const backupStamp = Date.now();
    try {
      const existing = await fs.lstat(file);
      if (!existing.isFile() || existing.isSymbolicLink()) throw new Error("Native sealed key must be a regular file.");
      backupName = `skill-key.os-sealed.bak-${Date.now()}`;
      await fs.rename(file, path.join(directory, backupName));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    // Archive any prior HMAC-signed governance ledger/head alongside the old key
    // (never deleted) so the fresh Keychain key starts a valid chain immediately.
    const govDir = path.join(directory, "skill-governance");
    for (const govFile of ["ledger.jsonl", "head.json"]) {
      const fullPath = path.join(govDir, govFile);
      try {
        const st = await fs.lstat(fullPath);
        if (st.isFile() && !st.isSymbolicLink()) {
          await fs.rename(fullPath, path.join(govDir, `${govFile}.bak-${backupStamp}`));
        }
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      }
    }
    keyPromise = undefined;
    await protectedKey();
    return { resealed: true, backupName };
  }
  async function runtimeHash() {
    const files: string[] = [];
    async function walk(directory: string) {
      for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isSymbolicLink()) throw new Error("Native artifact may not contain symlinks.");
        if (entry.isDirectory() && entry.name !== "node_modules") await walk(file);
        else if (entry.isFile() && /\.(?:js|cjs|json|sh|py|ts)$/.test(entry.name)) files.push(file);
      }
    }
    await walk(__dirname);
    const hash = crypto.createHash("sha256").update(`lsoa-runtime-v1\0${process.platform}\0${process.arch}\0${process.versions.node}\0`);
    for (const file of files.sort()) hash.update(path.relative(__dirname, file) + "\0").update(await fs.readFile(file));
    return hash.digest("hex");
  }
  const bootFingerprint = runtimeHash();
  const loadedRuntimeHash = async () => {
    const boot = await bootFingerprint;
    if (boot !== await runtimeHash()) throw new Error("Native bytes changed since launch; restart before execution.");
    return boot;
  };
  const runtime = new SkillGovernance({ root: path.join(root(), "skill-governance"), key: protectedKey, runtimeHash: loadedRuntimeHash, authorize: consent });
  function govern(channel: string, handler: (event: IpcMainInvokeEvent, ...args: any[]) => any) {
    if (READS.has(channel) || DELEGATED.has(channel)) return handler;
    const skill = CHANNELS[channel];
    if (!skill) throw new Error(`Unclassified native IPC channel: ${channel}`);
    return async (event: IpcMainInvokeEvent, ...args: any[]) => {
      const result = await runtime.run(skill, { channel, args: args.map(v => v ?? null) }, async () => handler(event, ...args),
        { forbidRetention: SECRET_CHANNELS.has(channel) });
      return result.value;
    };
  }
  async function exportDraft(ids: string[]) {
    await confirmControl("Approve selected chat examples for an encrypted training draft? This is NOT corpus approval or actual training.");
    const destination = await dialog.showSaveDialog({ title: "Save encrypted LSOA training draft", defaultPath: "lsoa-training-draft.gpcorpus",
      filters: [{ name: "Encrypted LSOA corpus draft", extensions: ["gpcorpus"] }] });
    if (destination.canceled || !destination.filePath) throw new Error("Draft export cancelled.");
    const draft = await runtime.trainingDraft(ids);
    // Exclusive creation avoids overwriting an existing dataset or following a symlink.
    const handle = await fs.open(destination.filePath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(JSON.stringify(draft.envelope) + "\n"); await handle.sync(); } finally { await handle.close(); }
    return { draft: true, trained: false, exampleCount: draft.exampleCount, corpusSha256: draft.corpusSha256,
      fileName: path.basename(destination.filePath), expiresAt: draft.expiresAt };
  }
  return { runtime, govern, protectedKey, resealProtectedKey, exportDraft };
}
