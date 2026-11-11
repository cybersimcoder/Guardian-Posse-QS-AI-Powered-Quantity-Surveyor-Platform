#!/usr/bin/env node
// Archive preparation only. Never extracts, installs services, or claims hardware acceptance.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

export const INDEX_URL = "https://isabelle.in.tum.de/website-Isabelle2024/dist/";
// Published publisher-HTTPS index inspected 2026-11-04. These are not signatures.
const mac = { name: "Isabelle2024_macos.tar.gz", bytes: 991041463, sha256: "22035f996f71ea1f03063f6f144195eb6a04974d4d916ed0772cd79569a28bc7" };
export const CATALOG = Object.freeze({
  "darwin-arm64": mac,
  "darwin-x64": mac,
  "linux-arm64": { name: "Isabelle2024_linux_arm.tar.gz", bytes: 650791843, sha256: "8d7595bf5f16c2b567a955f5b382e7c9fec390eccf6b711d2d763182d283f980" },
  "linux-x64": { name: "Isabelle2024_linux.tar.gz", bytes: 691403415, sha256: "603aaaf8abea36597af3b0651d2c162a86c0a0dd4420766f47e5724039639267" },
});

export async function verifyPinnedFile(file, entry) {
  const stat = await fsp.lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== entry.bytes) throw new Error("Archive type or exact size mismatch");
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  if (hash.digest("hex") !== entry.sha256) throw new Error("Archive SHA256 mismatch");
}

export async function stageArchive(entry, directory, { download = false, fetcher = fetch, chunkBytes = 32 * 1024 * 1024 } = {}) {
  const destination = path.join(directory, entry.name);
  try {
    await fsp.lstat(destination);
    await verifyPinnedFile(destination, entry);
    return destination;
  } catch (error) {
    if (error.code !== "ENOENT") throw error; // Preserve corrupt/occupied files for review.
    if (!download) throw new Error("Cached archive missing; no network fallback permitted");
  }
  await fsp.mkdir(directory, { recursive: true });
  const partial = `${destination}.part-${crypto.randomUUID()}`;
  try {
    if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > 32 * 1024 * 1024) throw new Error("Invalid bounded chunk size");
    const handle = await fsp.open(partial, "wx", 0o600);
    await handle.close();
    const deadline = Date.now() + 600_000;
    for (let start = 0; start < entry.bytes; start += chunkBytes) {
      const end = Math.min(start + chunkBytes, entry.bytes) - 1;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const remaining = deadline - Date.now();
          if (remaining <= 0) throw new Error("Archive preparation exceeded the 10-minute bound");
          const response = await fetcher(new URL(entry.name, INDEX_URL), {
            redirect: "error", headers: { Range: `bytes=${start}-${end}` },
            signal: AbortSignal.timeout(Math.min(60_000, remaining)),
          });
          const whole = start === 0 && end === entry.bytes - 1;
          if (!response.body || !(response.status === 206 || whole && response.status === 200)) throw new Error(`Publisher archive range refused: ${response.status}`);
          if (response.status === 206 && response.headers.get("content-range") !== `bytes ${start}-${end}/${entry.bytes}`) throw new Error("Publisher Content-Range does not match the pinned request");
          let bytes = 0;
          await pipeline(Readable.fromWeb(response.body), new Transform({
            transform(chunk, _encoding, callback) {
              bytes += chunk.length;
              callback(bytes > end - start + 1 ? new Error("Archive chunk exceeds pinned size") : null, chunk);
            },
          }), fs.createWriteStream(partial, { flags: "a" }));
          if (bytes !== end - start + 1) throw new Error("Archive chunk is truncated");
          break;
        } catch (error) {
          await fsp.truncate(partial, start); // A retry can never duplicate an interrupted chunk.
          if (attempt === 1 || Date.now() >= deadline) throw new Error(`${entry.name}: transfer failed at bytes ${start}-${end}: ${error.message}`, { cause: error });
        }
      }
    }
    await verifyPinnedFile(partial, entry);
    await fsp.link(partial, destination); // Atomic no-clobber publication, even across competing runs.
    return destination;
  } finally { await fsp.unlink(partial).catch(error => { if (error.code !== "ENOENT") throw error; }); }
}

async function main(args) {
  const options = { target: "", directory: path.resolve(".local/toolchains/downloads"), download: false, verify: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--target" || arg === "--directory") {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`${arg} requires a value`);
      options[arg.slice(2)] = args[++i];
    } else if (arg === "--download") options.download = true;
    else if (arg === "--verify") options.verify = true;
    else if (arg === "--help") {
      console.log("Usage: node scripts/offline/prepare-isabelle-toolchain.mjs --target darwin-arm64|darwin-x64|linux-arm64|linux-x64 [--directory ABSOLUTE_DIR] [--download|--verify]\nDefault: read-only plan. --download explicitly acquires the pinned publisher archive; --verify is cache-only. No extraction, installation, publisher-signature verification or hardware acceptance.");
      return;
    } else throw new Error(`Unknown option: ${arg}`);
  }
  if (!Object.hasOwn(CATALOG, options.target)) throw new Error("An explicit supported --target is required");
  if (!path.isAbsolute(options.directory)) throw new Error("--directory must be absolute");
  if (options.download && options.verify) throw new Error("--download and --verify are mutually exclusive");
  const entry = CATALOG[options.target];
  const archive = options.download || options.verify
    ? await stageArchive(entry, options.directory, { download: options.download })
    : path.join(options.directory, entry.name);
  console.log(JSON.stringify({
    schema: "gp.isabelle.archive-preparation.v1", target: options.target, archive,
    publisherIndex: INDEX_URL, archiveUrl: new URL(entry.name, INDEX_URL).href,
    expectedBytes: entry.bytes, expectedSha256: entry.sha256,
    archiveIntegrity: options.download || options.verify ? "MATCHED_PUBLISHED_SIZE_AND_SHA256" : "NOT_CHECKED",
    publisherSignature: "NOT_VERIFIED", targetExecution: "NOT_RUN", hardwareRoot: "NOT_VERIFIED",
    installationAcceptance: "NOT_READY", receiptSignature: "UNSIGNED",
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    const code = error.cause?.cause?.code || error.cause?.code || error.code;
    console.error(`ERROR: ${error.message}${code ? ` (${code})` : ""}`);
    process.exitCode = 1;
  });
}
