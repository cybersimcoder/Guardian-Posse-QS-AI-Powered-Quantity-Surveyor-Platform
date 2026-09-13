/**
 * Filesystem custody for documents retained by a local Hub.
 *
 * This module deliberately has no fallback directory.  A local Hub is only
 * addressed when both GP_LOCAL_HUB_DIR and GP_LOCAL_HUB_ID are configured.
 * The resulting receipt is an integrity receipt, not an enrollment or
 * compliance assertion.
 */
import { createHash, randomBytes } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { access, chmod, lstat, mkdir, open, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import type { FileHandle } from "node:fs/promises";

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SAFE_BASENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/;
const NOFOLLOW = fsConstants.O_NOFOLLOW ?? 0;
const DIRECTORY = fsConstants.O_DIRECTORY ?? 0;

export interface LocalHubDocumentWriteOptions {
  /** File name only; path separators and traversal segments are rejected. */
  basename: string;
  /** Optional path below <root>/<hub-id>; defaults to documents/. */
  segments?: readonly string[];
  /** Exact bytes to retain. */
  bytes?: Uint8Array | string;
  /** Copy a regular file without first loading it into memory. */
  sourcePath?: string;
}

export interface LocalHubDocumentReceipt {
  hubId: string;
  /** Relative to GP_LOCAL_HUB_DIR; never an absolute filesystem path. */
  relativePath: string;
  basename: string;
  bytes: number;
  sha256: string;
  persistedAt: string;
}

export class LocalHubDocumentWriterError extends Error {
  readonly code:
    | "LOCAL_HUB_UNCONFIGURED"
    | "LOCAL_HUB_INVALID_CONFIGURATION"
    | "LOCAL_HUB_UNSAFE_PATH"
    | "LOCAL_HUB_IO_ERROR";

  constructor(code: LocalHubDocumentWriterError["code"], message: string) {
    super(message);
    this.name = "LocalHubDocumentWriterError";
    this.code = code;
  }
}

function configurationError(message: string): LocalHubDocumentWriterError {
  return new LocalHubDocumentWriterError("LOCAL_HUB_INVALID_CONFIGURATION", message);
}

export function assertSafeSegment(value: string, label = "path segment"): string {
  if (typeof value !== "string" || !SAFE_SEGMENT.test(value) || value === "." || value === ".." || value.includes("\\") || value.includes("\0")) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", `${label} is not a safe single segment`);
  }
  return value;
}

export function assertSafeBasename(value: string): string {
  if (typeof value !== "string" || !SAFE_BASENAME.test(value) || value === "." || value === ".." || value.includes("/") || value.includes("\\") || value.includes("\0")) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "document basename is not safe");
  }
  return value;
}

export function configuredLocalHub(): { root: string; hubId: string } {
  const configuredRoot = process.env.GP_LOCAL_HUB_DIR;
  const hubId = process.env.GP_LOCAL_HUB_ID;
  if (!configuredRoot || !hubId) {
    throw new LocalHubDocumentWriterError(
      "LOCAL_HUB_UNCONFIGURED",
      "GP_LOCAL_HUB_DIR and GP_LOCAL_HUB_ID must be configured for local Hub archival",
    );
  }
  if (!path.isAbsolute(configuredRoot) || configuredRoot.includes("\0")) {
    throw configurationError("GP_LOCAL_HUB_DIR must be an absolute path");
  }
  // Do not accept lexical traversal in the configured root.  This keeps the
  // configured boundary unambiguous even before it exists and is realpathed.
  const rootParts = configuredRoot.split(path.sep).filter(Boolean);
  if (rootParts.some(part => part === "." || part === "..")) {
    throw configurationError("GP_LOCAL_HUB_DIR must not contain traversal segments");
  }
  assertSafeSegment(hubId, "GP_LOCAL_HUB_ID");
  return { root: path.resolve(configuredRoot), hubId };
}

async function ensureDescendantDirectory(directory: string): Promise<void> {
  try {
    const existing = await lstat(directory);
    if (existing.isSymbolicLink() || !existing.isDirectory()) {
      throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", `local Hub path is not a directory: ${directory}`);
    }
    await chmod(directory, 0o700);
    return;
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  try {
    await mkdir(directory, { mode: 0o700 });
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || (error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const created = await lstat(directory);
  if (created.isSymbolicLink() || !created.isDirectory()) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", `local Hub path is not a directory: ${directory}`);
  }
  await chmod(directory, 0o700);
}

async function ensureDirectoryTree(root: string, segments: readonly string[]): Promise<string> {
  // The configured root is an administrative boundary, not a directory this
  // writer owns.  In particular, never chmod its pre-existing ancestors
  // (/tmp, /home, /, etc.) while trying to create the custody tree.
  let rootStat;
  try {
    rootStat = await lstat(root);
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new LocalHubDocumentWriterError("LOCAL_HUB_INVALID_CONFIGURATION", "GP_LOCAL_HUB_DIR must already exist");
    }
    throw error;
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "GP_LOCAL_HUB_DIR must be a non-symlink directory");
  }
  const serviceUid = process.getuid?.();
  if (serviceUid !== undefined && rootStat.uid !== serviceUid) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_INVALID_CONFIGURATION", "GP_LOCAL_HUB_DIR is not owned by the service identity");
  }
  if ((rootStat.mode & 0o200) === 0) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_INVALID_CONFIGURATION", "GP_LOCAL_HUB_DIR is not owner-writable");
  }
  try {
    await access(root, fsConstants.W_OK | fsConstants.X_OK);
  } catch {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_INVALID_CONFIGURATION", "GP_LOCAL_HUB_DIR is not writable by the service identity");
  }
  const rootReal = await realpath(root);
  if (rootReal !== root) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "GP_LOCAL_HUB_DIR must not resolve through a symlink");
  }

  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    await ensureDescendantDirectory(current);
  }
  const directoryReal = await realpath(current);
  const relative = path.relative(rootReal, directoryReal);
  if (relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "local Hub path escapes configured root");
  }
  return current;
}

async function openRegularSource(sourcePath: string): Promise<{ handle: FileHandle; size: number }> {
  if (!path.isAbsolute(sourcePath) || sourcePath.includes("\0")) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "source path must be absolute");
  }
  const handle = await open(sourcePath, fsConstants.O_RDONLY | NOFOLLOW);
  try {
    const sourceStat = await handle.stat();
    if (!sourceStat.isFile()) throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "source path is not a regular file");
    return { handle, size: sourceStat.size };
  } catch (error) {
    await handle.close().catch(() => undefined);
    throw error;
  }
}

async function writeAll(handle: FileHandle, bytes: Uint8Array): Promise<void> {
  let offset = 0;
  while (offset < bytes.byteLength) {
    const result = await handle.write(bytes, offset, bytes.byteLength - offset);
    if (result.bytesWritten <= 0) throw new Error("short local Hub write");
    offset += result.bytesWritten;
  }
}

/**
 * Retain exact bytes below GP_LOCAL_HUB_DIR/GP_LOCAL_HUB_ID/documents/.
 * Writes are atomic and do not follow symlinks in the custody path.
 */
export async function writeLocalHubDocument(options: LocalHubDocumentWriteOptions): Promise<LocalHubDocumentReceipt> {
  const { root, hubId } = configuredLocalHub();
  assertSafeBasename(options.basename);
  const segments = ["documents", ...(options.segments ?? [])];
  for (const segment of segments) assertSafeSegment(segment);
  if ((options.bytes === undefined) === (options.sourcePath === undefined)) {
    throw new LocalHubDocumentWriterError("LOCAL_HUB_IO_ERROR", "provide exactly one of bytes or sourcePath");
  }

  const directory = await ensureDirectoryTree(root, [hubId, ...segments]);
  const target = path.join(directory, options.basename);
  const temporary = path.join(
    directory,
    `.${options.basename}.${process.pid}.${randomBytes(12).toString("hex")}.tmp`,
  );
  let temporaryHandle: FileHandle | undefined;
  let sourceHandle: FileHandle | undefined;
  const digest = createHash("sha256");
  let bytesWritten = 0;

  try {
    temporaryHandle = await open(
      temporary,
      fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_WRONLY | NOFOLLOW,
      0o600,
    );
    if (options.sourcePath !== undefined) {
      const source = await openRegularSource(options.sourcePath);
      sourceHandle = source.handle;
      const buffer = Buffer.allocUnsafe(1024 * 1024);
      for (;;) {
        const result = await sourceHandle.read(buffer, 0, buffer.length, null);
        if (result.bytesRead === 0) break;
        const chunk = buffer.subarray(0, result.bytesRead);
        await writeAll(temporaryHandle, chunk);
        digest.update(chunk);
        bytesWritten += result.bytesRead;
      }
    } else {
      const bytes = typeof options.bytes === "string" ? Buffer.from(options.bytes) : Buffer.from(options.bytes!);
      await writeAll(temporaryHandle, bytes);
      digest.update(bytes);
      bytesWritten = bytes.byteLength;
    }
    await temporaryHandle.sync();
    await temporaryHandle.close();
    temporaryHandle = undefined;
    if (sourceHandle) await sourceHandle.close();
    sourceHandle = undefined;

    // Refuse a symlink at the destination rather than silently replacing one.
    try {
      const existing = await lstat(target);
      if (existing.isSymbolicLink() || existing.isDirectory()) {
        throw new LocalHubDocumentWriterError("LOCAL_HUB_UNSAFE_PATH", "destination is not a regular document path");
      }
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    await rename(temporary, target);
    await chmod(target, 0o600);

    // Durability includes the directory entry, not just the temporary file.
    const parent = await open(directory, fsConstants.O_RDONLY | DIRECTORY | NOFOLLOW);
    try {
      await parent.sync();
    } finally {
      await parent.close();
    }

    const persisted = await lstat(target);
    if (!persisted.isFile() || (persisted.mode & 0o777) !== 0o600 || persisted.size !== bytesWritten) {
      throw new LocalHubDocumentWriterError("LOCAL_HUB_IO_ERROR", "local Hub document failed post-write custody checks");
    }
    return {
      hubId,
      relativePath: path.relative(root, target),
      basename: options.basename,
      bytes: bytesWritten,
      sha256: digest.digest("hex"),
      persistedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (temporaryHandle) await temporaryHandle.close().catch(() => undefined);
    if (sourceHandle) await sourceHandle.close().catch(() => undefined);
    await rm(temporary, { force: true }).catch(() => undefined);
    if (error instanceof LocalHubDocumentWriterError) throw error;
    throw new LocalHubDocumentWriterError("LOCAL_HUB_IO_ERROR", "local Hub document write failed");
  }
}

export const writeLocalHubDocumentBytes = writeLocalHubDocument;