"use strict";
// The signed Resources tree is immutable. Standalone setup uses a NEW private
// per-user working copy; managed Hubs bypass this module entirely.
const fs = require("node:fs/promises");
const path = require("node:path");
async function prepareRuntimeHome({ bundledRoot, userData, identity, confirm }) {
  if (!/^[a-f0-9]{64}$/.test(identity || "")) throw Error("Approved runtime input binding missing");
  const parent = path.join(userData, "jacob-runtime"), target = path.join(parent, "1.1.0");
  let existing = null;
  try { existing = await fs.lstat(target); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  if (existing) {
    const st = existing;
    if (!st.isDirectory() || st.isSymbolicLink()) throw Error("Unsafe runtime destination");
    const marker = await fs.lstat(path.join(target, "desktop-runtime-origin.json"));
    if (!marker.isFile() || marker.isSymbolicLink() || marker.size > 4096) throw Error("Unsafe runtime marker");
    const record = JSON.parse(await fs.readFile(path.join(target, "desktop-runtime-origin.json"), "utf8"));
    if (record.schema !== "gp.jacob.runtime-home.v1" || record.copiedCredentials !== false ||
        record.inputInventorySha256 !== identity)
      throw Error("Existing runtime belongs to another candidate; explicit migration required");
    return target; // Existing .env/keys stay in place and are never recopied.
  } // Missing/invalid completion markers stop here, before prompting or copying.
  if (!await confirm()) throw Error("Standalone setup was not authorized");
  await fs.mkdir(userData, { recursive: true, mode: 0o700 });
  if ((await fs.lstat(userData)).isSymbolicLink()) throw Error("Linked application data directory");
  await fs.mkdir(parent, { recursive: true, mode: 0o700 });
  if ((await fs.lstat(parent)).isSymbolicLink()) throw Error("Linked runtime parent");
  const stage = await fs.mkdtemp(path.join(parent, ".prepare-"));
  // Retain failed stages; no automatic deletion or retry over prior data.
  const copy = path.join(stage, "runtime");
  await fs.cp(bundledRoot, copy, { recursive: true, dereference: false,
    verbatimSymlinks: true, force: false, errorOnExist: true });
  await fs.writeFile(path.join(copy, "desktop-runtime-origin.json"), JSON.stringify({
    schema: "gp.jacob.runtime-home.v1", inputInventorySha256: identity,
    qualification: "NOT_VERIFIED", copiedCredentials: false,
  }) + "\n", { flag: "wx", mode: 0o600 });
  // Refuse an intervening destination, including an empty or linked one.
  await fs.mkdir(target, { mode: 0o700 });
  const markerName = "desktop-runtime-origin.json";
  for (const item of await fs.readdir(copy))
    if (item !== markerName) await fs.rename(path.join(copy, item), path.join(target, item));
  // A partial copy never receives a completion marker.
  await fs.rename(path.join(copy, markerName), path.join(target, markerName));
  await fs.rmdir(copy); await fs.rmdir(stage);
  return target;
}
module.exports = { prepareRuntimeHome };
