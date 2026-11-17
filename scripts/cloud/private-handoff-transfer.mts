#!/usr/bin/env node
/** Private, short-lived transport for an already checksum-pinned release ZIP. */
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { objectStorageClient } from "../../artifacts/api-server/src/lib/objectStorage.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const expected = "2e92074a0f7c02961ca387b229c186f48b2aa9f1fa8ac06d7c6f3c7daee64fc0";
const filename = "gp-cloud-project-api-live-update.zip";
const directory = path.join(root, "generated-artifacts/private-cloud-transfer");
const receiptFile = path.join(directory, "receipt.json");

function requireValue(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function main() {
  if (process.argv[2] === "--cleanup") {
    const receipt = JSON.parse(await readFile(receiptFile, "utf8"));
    requireValue(receipt.sha256 === expected, "transfer receipt identity differs");
    requireValue(typeof receipt.generation === "string" && /^\d+$/.test(receipt.generation),
      "transfer generation is missing");
    requireValue(typeof receipt.object === "string" &&
      receipt.object.includes("/cloud-transfer/") && receipt.object.endsWith("/" + filename),
      "unexpected transfer object");
    const file = objectStorageClient.bucket(receipt.bucket).file(receipt.object);
    await file.delete({ ifGenerationMatch: receipt.generation, ignoreNotFound: true });
    await unlink(path.join(directory, "fetch-private-handoff.py")).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    await unlink(receiptFile);
    console.log(JSON.stringify({ status: "PRIVATE_TRANSFER_OBJECT_REMOVED" }));
    return;
  }
  requireValue(process.argv.length === 2, "unsupported transfer mode");
  const raw = await readFile(path.join(root, "generated-artifacts", filename));
  requireValue(createHash("sha256").update(raw).digest("hex") === expected, "handoff identity differs");
  requireValue(raw.length === 80424994, "handoff size differs");
  const configured = process.env.PRIVATE_OBJECT_DIR;
  requireValue(configured, "existing private storage is not configured");
  const [bucketName, ...prefixParts] = configured.replace(/^\/+/, "").replace(/\/+$/, "").split("/");
  requireValue(bucketName && prefixParts.length, "existing private storage path is invalid");
  const prefix = prefixParts.join("/") + "/cloud-transfer/" + randomUUID();
  const bucket = objectStorageClient.bucket(bucketName);
  // Verify anonymous denial with a harmless sibling before uploading software.
  const canary = bucket.file(prefix + "/privacy-check.txt");
  try {
    await canary.save(Buffer.from("private transfer privacy check\n"), {
      resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "text/plain", cacheControl: "private, no-store" },
    });
    await canary.getMetadata();
    const response = await fetch("https://storage.googleapis.com/" + bucketName + "/" +
      prefix.split("/").map(encodeURIComponent).join("/") + "/privacy-check.txt", {
      method: "HEAD", redirect: "error", signal: AbortSignal.timeout(30000),
    });
    requireValue(response.status === 401 || response.status === 403 || response.status === 404,
      "storage did not deny anonymous access; software was not uploaded");
  } finally {
    await canary.delete({ ignoreNotFound: true });
  }
  const objectName = prefix + "/" + filename;
  const file = bucket.file(objectName);
  await file.save(raw, {
    resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
    metadata: {
      contentType: "application/zip", cacheControl: "private, no-store",
      metadata: { "custom:aclPolicy": JSON.stringify({
        owner: "private-cloud-transfer:" + randomUUID(), visibility: "private", aclRules: [],
      }) },
    },
  });
  const [metadata] = await file.getMetadata();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  // No URL or credential is written to the ordinary receipt or printed.
  await writeFile(receiptFile, JSON.stringify({
    bucket: bucketName, object: objectName, generation: metadata.generation,
    sha256: expected, bytes: raw.length, anonymousCanaryDenied: true,
  }), { mode: 0o600, flag: "wx" });
  try {
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const response = await fetch("http://127.0.0.1:1106/object-storage/signed-object-url", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bucket_name: bucketName, object_name: objectName,
        method: "GET", expires_at: expires }),
      signal: AbortSignal.timeout(30000),
    });
    requireValue(response.ok, "private download grant could not be issued");
    const { signed_url: url } = await response.json() as { signed_url: string };
    requireValue(typeof url === "string" && new URL(url).protocol === "https:", "unsafe private grant");
    const template = await readFile(path.join(root, "scripts/cloud/fetch-private-handoff.py"), "utf8");
    requireValue(template.split('"BUILDER_BINDS_PRIVATE_DOWNLOAD_URL"').length === 2, "download marker differs");
    const helper = template.replace('"BUILDER_BINDS_PRIVATE_DOWNLOAD_URL"', JSON.stringify(url));
    await writeFile(path.join(directory, "fetch-private-handoff.py"), helper, { mode: 0o600, flag: "wx" });
    console.log(JSON.stringify({
      status: "PRIVATE_CHECKSUM_BOUND_TRANSFER_READY",
      helper: "generated-artifacts/private-cloud-transfer/fetch-private-handoff.py",
      helperBytes: Buffer.byteLength(helper), sha256: expected, bytes: raw.length,
      anonymousCanaryDenied: true, expiresAt: expires,
      helperContainsScopedDownloadGrant: true, vmChanged: false,
    }, null, 2));
  } catch {
    await file.delete({ ifGenerationMatch: metadata.generation, ignoreNotFound: true });
    throw new Error("private transfer preparation failed; software object was removed");
  }
}

main().catch(() => {
  // Provider errors may contain signed URLs. Never echo their text.
  console.error("PRIVATE_HANDOFF_TRANSFER_FAILED: inspect configuration without printing grants or credentials");
  process.exitCode = 1;
});
