// Reproducible unsigned qualification candidate, never customer release media.
import { build } from "esbuild";
import { readFile, writeFile, mkdir, mkdtemp, copyFile, readdir, lstat, rename, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const api = dirname(dirname(fileURLToPath(import.meta.url)));
const workspace = resolve(api, "../..");
const parent = join(workspace, "deliverables");
const target = join(parent, "native-document-qualification");
await mkdir(parent, { recursive: true });
const staging = await mkdtemp(join(parent, ".native-document-build-"));
const marker = ".qualification-candidate";
try {
  for (const [entry, output] of [["guardian-native-bridge.ts", "receiver.mjs"], ["native-qualification-library.ts", "native-library.mjs"]]) {
    await build({ entryPoints: [join(api, "scripts", entry)], outfile: join(staging, output),
      bundle: true, platform: "node", format: "esm", target: "node20", sourcemap: false, logLevel: "warning" });
  }
  for (const name of ["hub_document_inspector.py", "native_document_worker.py",
    "native_document_supervisor.mjs", "native_qualification_check.mjs"]) {
    await copyFile(join(workspace, "scripts/defense-study", name), join(staging, name));
  }
  await copyFile(join(workspace, "docs/security/pi-fleet-native-bridge-qualification.md"), join(staging, "README.md"));
  await writeFile(join(staging, marker), "UNSIGNED QUALIFICATION CANDIDATE; LIVE ADMISSION BLOCKED\n");
  const files = {};
  for (const name of (await readdir(staging)).sort()) {
    const bytes = await readFile(join(staging, name));
    files[name] = { bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  }
  await writeFile(join(staging, "checksums.json"), JSON.stringify({
    schema: "gp.native.qualification-inventory.v1", mode: "qualification",
    authentication: "unsigned-checksum-inventory", liveAdmission: false,
    customerReleaseReady: false, files,
  }, null, 2) + "\n");
  const existing = await lstat(target).catch(error => { if (error.code === "ENOENT") return null; throw error; });
  if (existing) {
    if (!existing.isDirectory() || existing.isSymbolicLink() ||
      await readFile(join(target, marker), "utf8") !== "UNSIGNED QUALIFICATION CANDIDATE; LIVE ADMISSION BLOCKED\n") {
      throw Error("refusing to replace an unmarked output directory");
    }
    const generatedNames = new Set([...Object.keys(files), "checksums.json"]);
    if ((await readdir(target)).some(name => !generatedNames.has(name))) {
      throw Error("refusing to remove non-generated files from the candidate directory");
    }
    const old = `${staging}.previous`;
    await rename(target, old);
    try { await rename(staging, target); } catch (error) { await rename(old, target); throw error; }
    await rm(old, { recursive: true });
  } else await rename(staging, target);
  console.log("Built deliverables/native-document-qualification; unsigned candidate, NOT READY for live dispatch.");
} finally { await rm(staging, { recursive: true, force: true }); }