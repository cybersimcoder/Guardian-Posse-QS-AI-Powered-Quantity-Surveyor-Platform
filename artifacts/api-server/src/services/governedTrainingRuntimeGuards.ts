import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import path from "node:path";

export const GOVERNED_RUN_ROOT = "/private/tmp/gp-governed-training";
export const SANDBOX_PROFILE_TEMPLATE =
  '(version 1)(deny default)(allow process*)(allow file-read* (subpath (param "RUN_DIR")) (subpath "/System") (subpath "/usr/lib") (subpath "/usr/local/lib") (literal "/usr/bin/sandbox-exec") (literal "/usr/local/bin/mlx-lora-train"))(allow file-write* (subpath (param "RUN_DIR")))(deny network*)';
export const SANDBOX_PROFILE_TEMPLATE_HASH = createHash("sha256").update(SANDBOX_PROFILE_TEMPLATE).digest("hex");

export async function measureTrustedExecutable(file: string, expectedHash: string) {
  const st = await lstat(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== 0 || (st.mode & 0o022) !== 0 || st.nlink !== 1) throw new Error("untrusted_executable");
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await handle.stat(), bytes = await handle.readFile(), after = await handle.stat();
    if (before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs) throw new Error("executable_changed_during_measurement");
    const actual = createHash("sha256").update(bytes).digest("hex");
    if (actual !== expectedHash) throw new Error("executable_hash_drift");
    return actual;
  } finally { await handle.close(); }
}

export async function readContainedAdapter(runDir: string, outputDir: string, adapter: string, maxBytes: number): Promise<Buffer> {
  const runReal = await realpath(runDir);
  for (const candidate of [outputDir, adapter]) {
    const st = await lstat(candidate);
    if (st.isSymbolicLink()) throw new Error("output_symlink");
    const actual = await realpath(candidate);
    if (actual !== runReal && !actual.startsWith(`${runReal}${path.sep}`)) throw new Error("output_path_escape");
  }
  const out = await lstat(outputDir), leaf = await lstat(adapter);
  if (!out.isDirectory() || !leaf.isFile() || leaf.nlink !== 1 || leaf.size < 1 || leaf.size > maxBytes) throw new Error("invalid_adapter_artifact");
  const entries = await import("node:fs/promises").then(fs => fs.readdir(outputDir));
  if (entries.length !== 1 || entries[0] !== path.basename(adapter)) throw new Error("unexpected_adapter_artifact");
  const handle = await open(adapter, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await handle.stat(), bytes = await handle.readFile(), after = await handle.stat();
    if (before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs) throw new Error("adapter_changed_during_read");
    return bytes;
  } finally { await handle.close(); }
}