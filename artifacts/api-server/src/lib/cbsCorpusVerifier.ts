/**
 * The only reader for approved CBS corpus source bytes.  Callers get a
 * short-lived, private materialization after every custody invariant has been
 * checked; they must never substitute a usage-event hash for this path.
 */
import fs from "node:fs";
import path from "node:path";
import { ObjectStorageService } from "./objectStorage.js";
import { decryptCorpusBytes, MAX_CORPUS_BYTES, sha256 } from "./cbsCorpusCustody.js";

export type CbsCorpusRow = Record<string, any>;

const stateDirectory = () => path.resolve(
  process.env.GOVERNED_NUCLEUS_STATE_DIR ?? path.join(process.cwd(), "../../.nucleus/state"),
);

async function readBoundedObject(file: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  const source = file.createReadStream();
  await new Promise<void>((resolve, reject) => {
    source.on("data", (chunk: Buffer | Uint8Array | string) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += bytes.length;
      if (total > MAX_CORPUS_BYTES + 64) return source.destroy(new Error("corpus_ciphertext_too_large"));
      chunks.push(bytes);
    });
    source.on("end", resolve);
    source.on("error", reject);
  });
  return Buffer.concat(chunks, total);
}

/** Verifies approval state, immutable generation, plaintext length/hash and manifest hash. */
export async function verifiedApprovedCorpusBytes(row: CbsCorpusRow, storage = new ObjectStorageService(), requireCurrentApproval = true): Promise<Buffer> {
  if (
    row.deleted_at ||
    (requireCurrentApproval && (
      row.approval_status !== "approved" || !row.expires_at ||
      new Date(row.expires_at).getTime() <= Date.now() ||
      !row.retention_until || new Date(row.retention_until).getTime() <= Date.now()
    ))
  ) throw new Error("corpus_approval_not_current");
  let ciphertext: Buffer;
  if (row.source_storage === "object-store-encrypted") {
    if (!row.source_generation || !/^\d+$/.test(String(row.source_generation))) throw new Error("corpus_generation_missing");
    ciphertext = await readBoundedObject(await storage.getObjectEntityFile(String(row.source_locator), String(row.source_generation)));
  } else if (row.source_storage === "local-encrypted") {
    const locator = String(row.source_locator);
    if (!/^[0-9a-f-]{36}\.bin$/i.test(locator)) throw new Error("invalid_local_corpus_locator");
    ciphertext = fs.readFileSync(path.join(stateDirectory(), "corpora", locator));
    if (ciphertext.length > MAX_CORPUS_BYTES + 64) throw new Error("corpus_ciphertext_too_large");
  } else throw new Error("unsupported_corpus_storage");
  const source = decryptCorpusBytes(ciphertext, JSON.parse(String(row.source_envelope)));
  if (source.length !== Number(row.source_bytes) || sha256(source) !== row.source_sha256 ||
      sha256(String(row.manifest_json)) !== row.manifest_sha256) {
    throw new Error("corpus_provenance_validation_failed");
  }
  return source;
}

/** Creates a 0700 directory and 0600 plaintext file for a single local run. */
export async function materializeVerifiedCorpus(row: CbsCorpusRow, directory: string): Promise<string> {
  const bytes = await verifiedApprovedCorpusBytes(row);
  await fs.promises.mkdir(directory, { recursive: true, mode: 0o700 });
  await fs.promises.chmod(directory, 0o700);
  const output = path.join(directory, "approved-corpus");
  await fs.promises.writeFile(output, bytes, { flag: "wx", mode: 0o600 });
  return output;
}