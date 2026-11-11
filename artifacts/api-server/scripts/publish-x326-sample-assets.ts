/** Publish only the three owner-approved X-326 case documents to App Storage. */
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { objectStorageClient, ObjectStorageService } from "../src/lib/objectStorage";

const files = [
  { id: "report", filename: "X326-forward-plan-demonstration.html", contentType: "text/html; charset=utf-8" },
  { id: "plan", filename: "X326-full-plan-forward.md", contentType: "text/markdown; charset=utf-8" },
  { id: "evidence", filename: "X326-source-evidence.zip", contentType: "application/zip" },
];
const publicRoot = new ObjectStorageService().getPublicObjectSearchPaths()[0];
const root = publicRoot.replace(/^\/+/, "");
const slash = root.indexOf("/");
if (slash < 1) throw new Error("Invalid public storage configuration");
const bucket = objectStorageClient.bucket(root.slice(0, slash));
const prefix = root.slice(slash + 1).replace(/\/+$/, "");
const records = [];
for (const entry of files) {
  const bytes = await readFile(new URL(`../../../.agents/outputs/fpe-x326/delivery/${entry.filename}`, import.meta.url));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const objectPath = `fpe-samples/x326/${sha256}/${entry.filename}`;
  const file = bucket.file(`${prefix}/${objectPath}`);
  await file.save(bytes, {
    resumable: false,
    metadata: { contentType: entry.contentType, cacheControl: "public, max-age=31536000, immutable",
      metadata: { sha256, releaseScope: "owner-approved-historical-sample" } },
  });
  const [retained] = await file.download();
  if (createHash("sha256").update(retained).digest("hex") !== sha256) {
    throw new Error(`Stored document integrity failed: ${entry.id}`);
  }
  records.push({ ...entry, objectPath, bytes: bytes.length, sha256 });
}
const manifest = new URL("../src/data/fpeX326Downloads.json", import.meta.url);
await mkdir(new URL("../src/data/", import.meta.url), { recursive: true });
await writeFile(manifest, JSON.stringify(records, null, 2) + "\n");
console.log(JSON.stringify(records.map(({ id, bytes, sha256 }) => ({ id, bytes, sha256 }))));
