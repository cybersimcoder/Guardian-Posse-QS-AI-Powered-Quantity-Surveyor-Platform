"use strict";
// Operator-invoked frontend repair. No backend, database, installer or service calls.
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const FRONT = "artifacts/guardian-qs/";
const SHARED_AUTH = new Set(["index.ts", "local-operator.ts", "local-operator-gate.ts", "local-account-recovery.ts"]
  .map(p => "lib/api-client-react/src/" + p));
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

function owned(root, relative, uid, missing = false) {
  if (typeof relative !== "string" || relative.startsWith("/") ||
      relative.split("/").some(p => !p || p === "." || p === ".."))
    throw Error("Unsafe repair path");
  const parts = relative.split("/");
  let p = root;
  for (let i = 0; i < parts.length; i++) {
    p = path.join(p, parts[i]);
    try {
      const s = fs.lstatSync(p);
      if (s.isSymbolicLink() || s.uid !== uid ||
          (i < parts.length - 1 ? !s.isDirectory() : !s.isFile()))
        throw Error("Unsafe repair destination: " + relative);
    } catch (e) {
      if (missing && e.code === "ENOENT" && i === parts.length - 1) return p;
      throw e;
    }
  }
  return p;
}
function atomic(file, bytes, mode = 0o600) {
  const tmp = file + ".gp-ui-" + crypto.randomBytes(12).toString("hex");
  const fd = fs.openSync(tmp, "wx", mode);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  try { fs.renameSync(tmp, file); }
  finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
function validate(payload, root, uid) {
  if (payload.schema !== "gp.mac-hub.frontend-compatibility-repair.v1" ||
      payload.scope !== "frontend-only-source-and-browser-assets" ||
      payload.backendUpdate !== false || payload.databaseOperations !== false ||
      payload.serviceRestart !== false || payload.productionReady !== false ||
      !Array.isArray(payload.files) || !payload.files.length || payload.files.length > 30)
    throw Error("Invalid repair scope");
  const seen = new Set();
  const rows = payload.files.map(row => {
    if (!(row.file.startsWith(FRONT + "src/") || SHARED_AUTH.has(row.file)) || seen.has(row.file) ||
        !/^[a-f0-9]{64}$/.test(row.after) ||
        (row.before !== null && !/^[a-f0-9]{64}$/.test(row.before)))
      throw Error("Invalid source manifest");
    seen.add(row.file);
    const bytes = Buffer.from(row.content, "base64");
    if (bytes.length > 4 * 1024 * 1024 || sha(bytes) !== row.after)
      throw Error("Repair payload integrity failed");
    const target = owned(root, row.file, uid, true);
    const old = fs.existsSync(target) ? fs.readFileSync(target) : null;
    const observed = old ? sha(old) : null;
    if (observed !== row.before && observed !== row.after)
      throw Error("STOP: source changed or new path occupied: " + row.file);
    return { ...row, target, bytes, old, changed: observed !== row.after,
      mode: old ? fs.statSync(target).mode & 0o777 : 0o644 };
  });
  const preserved = ["artifacts/api-server/src/app.ts", "scripts/offline/start.sh",
    FRONT + "vite.config.ts", FRONT + "package.json"];
  if (!Array.isArray(payload.preserved) || payload.preserved.length !== preserved.length ||
      new Set(payload.preserved.map(r => r.file)).size !== preserved.length ||
      payload.preserved.some(r => !preserved.includes(r.file) || !/^[a-f0-9]{64}$/.test(r.sha256)))
    throw Error("Invalid preserved-file boundary");
  for (const row of payload.preserved) {
    if (seen.has(row.file) || sha(fs.readFileSync(owned(root, row.file, uid))) !== row.sha256)
      throw Error("STOP: preserved native file changed: " + row.file);
  }
  return rows;
}
function webIndex({ port = 5173, timeoutMs = 5000 } = {}) {
  // Never reuse a pooled socket across the synchronous native compilation.
  // A fresh, direct loopback request also avoids proxy and global-fetch state.
  return new Promise((resolve, reject) => {
    let settled = false, timer;
    const fail = code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      request.destroy();
      reject(Object.assign(Error("Local web probe failed"), { code }));
    };
    const request = require("node:http").get({
      hostname: "127.0.0.1", port, path: "/", agent: false,
      headers: { Connection: "close", "Accept-Encoding": "identity" },
    }, response => {
      const chunks = [];
      let size = 0;
      response.on("error", error => fail(error.code || "WEB_RESPONSE_ERROR"));
      response.on("aborted", () => fail("WEB_RESPONSE_ABORTED"));
      if (response.statusCode !== 200) {
        fail("WEB_HTTP_" + response.statusCode);
        response.destroy();
        return;
      }
      response.on("data", chunk => {
        size += chunk.length;
        if (size > 1024 * 1024) {
          fail("WEB_RESPONSE_TOO_LARGE");
          response.destroy();
        } else chunks.push(chunk);
      });
      response.on("end", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(Buffer.concat(chunks));
      });
    });
    request.on("error", error => fail(error.code || "WEB_CONNECTION_ERROR"));
    timer = setTimeout(() => fail("WEB_TIMEOUT"), timeoutMs);
  });
}
function buildUI(root, out) {
  const cwd = path.join(root, FRONT);
  const vitePackage = require.resolve("vite/package.json", { paths: [cwd] });
  if (!JSON.parse(fs.readFileSync(vitePackage)).version.startsWith("7."))
    throw Error("STOP: preview/toolchain version requires separate review");
  const vite = path.join(path.dirname(vitePackage), "bin/vite.js");
  const home = path.join(path.dirname(out), "compiler-home");
  fs.mkdirSync(home, { mode: 0o700 });
  // No inherited application credentials, signing authority, or package hooks.
  const env = {
    PATH: process.env.PATH || path.dirname(process.execPath), HOME: home,
    TMPDIR: path.dirname(out), LANG: "en_US.UTF-8", NODE_ENV: "production",
    BASE_PATH: "/", PORT: "5173", HUB_API_PORT: "18080",
    VITE_GP_AUTH_MODE: "local", VITE_CLERK_PUBLISHABLE_KEY: "",
  };
  const r = spawnSync(process.execPath, [vite, "build", "--config", "vite.config.ts",
    "--outDir", out, "--emptyOutDir"], { cwd, env, stdio: "inherit", timeout: 300000 });
  if (r.error || r.status !== 0 || r.signal) throw Error("Native UI build failed; live index was not replaced");
}
function assetFiles(directory) {
  const files = [];
  function walk(relative) {
    for (const name of fs.readdirSync(path.join(directory, relative))) {
      const p = path.join(relative, name), s = fs.lstatSync(path.join(directory, p));
      if (s.isSymbolicLink()) throw Error("Build contains a symlink");
      if (s.isDirectory()) walk(p);
      else if (s.isFile() && /-[A-Za-z0-9_-]{8,}\.(?:m?js|css|svg|png|jpe?g|webp|ico|woff2?|ttf)$/.test(name))
        files.push(p);
      else throw Error("Unsupported build entry");
    }
  }
  walk("assets");
  return files;
}
async function repair({ payload, root, apply = false, platform = process.platform,
  arch = process.arch, uid = process.getuid(), observe = webIndex, compile = buildUI,
  recoveryParent = path.join(os.homedir(), ".guardianposse-ui-recovery") }) {
  if (platform !== "darwin" || arch !== "arm64" || uid === 0)
    throw Error("Run as the existing Apple Silicon Mac Hub owner, without sudo");
  root = fs.realpathSync(root);
  if (!fs.statSync(root).isDirectory() || fs.statSync(root).uid !== uid)
    throw Error("Hub root ownership mismatch");
  const rows = validate(payload, root, uid);
  const index = owned(root, FRONT + "dist/public/index.html", uid);
  const observeAt = async stage => {
    try { return await observe(); }
    catch (error) {
      const candidate = error.cause?.code || error.code;
      const code = typeof candidate === "string" && /^[A-Z0-9_]+$/.test(candidate)
        ? candidate : "WEB_PROBE_FAILED";
      throw Error(`Local web verification failed at ${stage} [${code}]`);
    }
  };
  const originalIndex = fs.readFileSync(index), served = await observeAt("preflight");
  if (sha(served) !== sha(originalIndex))
    throw Error("STOP: port 5173 is not serving the selected on-disk index");
  const summary = { status: "PREFLIGHT_PASSED", files: rows.length,
    changes: rows.filter(r => r.changed).length, backendUpdate: false,
    databaseOperations: false, serviceRestart: false,
    signature: "NOT_PROVIDED", productionReady: false, nativeAcceptance: "NOT_VERIFIED" };
  if (!apply) return summary;
  const lock = path.join(root, FRONT, ".gp-ui-repair-lock");
  fs.mkdirSync(lock, { mode: 0o700 });
  let recovery;
  try {
    if (!fs.existsSync(recoveryParent)) fs.mkdirSync(recoveryParent, { mode: 0o700 });
    const s = fs.lstatSync(recoveryParent);
    if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== uid || (s.mode & 0o077))
      throw Error("Recovery parent must be private and owned by the Hub operator");
    recovery = fs.mkdtempSync(path.join(recoveryParent, "repair-"));
    fs.chmodSync(recovery, 0o700);
  } catch (e) { fs.rmdirSync(lock); throw e; }
  const journal = { schema: "gp.mac-hub.ui-recovery.v1", root,
    originalIndex: originalIndex.toString("base64"), originalIndexSha256: sha(originalIndex),
    files: rows.filter(r => r.changed).map(r => ({
      file: r.file, before: r.old?.toString("base64") ?? null,
      beforeSha256: r.old ? sha(r.old) : null, after: r.after, mode: r.mode,
    })) };
  try { atomic(path.join(recovery, "recovery.json"), Buffer.from(JSON.stringify(journal))); }
  catch (e) { fs.rmdirSync(lock); throw e; }
  const changed = [];
  let publishedIndex = null;
  try {
    for (const row of rows.filter(r => r.changed)) {
      owned(root, row.file, uid, true);
      const live = fs.existsSync(row.target) ? sha(fs.readFileSync(row.target)) : null;
      if (live !== row.before) throw Error("Source changed during apply: " + row.file);
      atomic(row.target, row.bytes, row.mode); changed.push(row);
    }
    const out = path.join(recovery, "browser-build");
    compile(root, out);
    validate(payload, root, uid);
    if (sha(await observeAt("after-build-before-publish")) !== sha(originalIndex) ||
        sha(fs.readFileSync(index)) !== sha(originalIndex))
      throw Error("Live index changed during compilation");
    const fresh = fs.readFileSync(path.join(out, "index.html"));
    if (!fresh.toString().includes('/assets/')) throw Error("Invalid root-path browser build");
    const incoming = assetFiles(out);
    for (const p of incoming) {
      const destination = owned(root, FRONT + "dist/public/" + p, uid, true);
      const bytes = fs.readFileSync(path.join(out, p));
      if (fs.existsSync(destination) && sha(fs.readFileSync(destination)) !== sha(bytes))
        throw Error("STOP: existing browser asset would be overwritten: " + p);
    }
    // Preserve all old assets so already-open tabs can still lazy-load them.
    for (const p of incoming) {
      const destination = owned(root, FRONT + "dist/public/" + p, uid, true);
      if (!fs.existsSync(destination))
        fs.writeFileSync(destination, fs.readFileSync(path.join(out, p)), { flag: "wx", mode: 0o644 });
    }
    const mode = fs.statSync(index).mode & 0o777;
    atomic(index, fresh, mode); publishedIndex = sha(fresh);
    if (sha(await observeAt("after-publish")) !== publishedIndex)
      throw Error("Preview did not serve the new index; recovery required");
    validate(payload, root, uid);
    fs.rmdirSync(lock);
    return { ...summary, status: "UI_REPAIR_APPLIED", servedIndexSha256: publishedIndex,
      recovery, note: "Hard-refresh the local browser and verify the existing local account. No backend or service was restarted." };
  } catch (error) {
    const conflicts = [];
    if (publishedIndex) {
      if (sha(fs.readFileSync(index)) === publishedIndex)
        atomic(index, originalIndex, fs.statSync(index).mode & 0o777);
      else conflicts.push("browser index");
    }
    for (const row of changed.reverse()) {
      if (sha(fs.readFileSync(row.target)) !== row.after) { conflicts.push(row.file); continue; }
      if (row.old) atomic(row.target, row.old, row.mode);
      else fs.unlinkSync(row.target);
    }
    fs.rmdirSync(lock);
    error.message += `; recovery retained at ${recovery}` +
      (conflicts.length ? "; concurrent edits preserved; manual recovery needed: " + conflicts.join(", ") :
        "; original source/index restored; unused new assets retained");
    throw error;
  }
}
module.exports = { repair, validate, sha, webIndex };
