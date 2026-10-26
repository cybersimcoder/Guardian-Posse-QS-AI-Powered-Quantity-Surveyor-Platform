import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { processTable, sameProcess } from "./processes.mjs";

export function regular(file, uid = process.getuid()) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.uid !== uid || st.nlink !== 1 || (st.mode & 0o022))
    throw Error("UNSAFE_CONTROL_FILE");
  return st;
}

export function validateRoot(input) {
  if (!path.isAbsolute(input) || !["darwin", "linux"].includes(process.platform) || process.getuid() === 0)
    throw Error("NATIVE_NON_ROOT_USER_AND_ABSOLUTE_ROOT_REQUIRED");
  const root = fs.realpathSync(input);
  if (root === path.parse(root).root || root === process.env.HOME) throw Error("INSTALLATION_ROOT_REQUIRED");
  const stat = fs.statSync(root);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o022)) throw Error("UNSAFE_INSTALLATION_ROOT");
  regular(path.join(root, "scripts/offline/start.sh"));
  return root;
}

export function controlDirectory(root, create = false) {
  let current = root;
  for (const name of [".nucleus", "hub-control"]) {
    current = path.join(current, name);
    if (create && !fs.existsSync(current)) fs.mkdirSync(current, { mode: 0o700 });
    const st = fs.lstatSync(current);
    if (st.isSymbolicLink() || !st.isDirectory() || st.uid !== process.getuid() || (st.mode & 0o022))
      throw Error("UNSAFE_CONTROL_DIRECTORY");
  }
  return current;
}

export function readLock(root) {
  const dir = controlDirectory(root);
  const lock = path.join(dir, "operation.lock");
  const st = fs.lstatSync(lock);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid() || (st.mode & 0o077))
    throw Error("UNSAFE_OPERATION_LOCK");
  const file = path.join(lock, "owner.json");
  regular(file);
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (value.root !== root || !["start", "stop", "uninstall"].includes(value.action) ||
      !/^[a-f0-9-]{36}$/.test(value.token || "") || !Number.isSafeInteger(value.owner?.pid) ||
      value.owner.uid !== process.getuid() || typeof value.owner.birth !== "string")
    throw Error("UNRECOGNIZED_OPERATION_LOCK");
  return { ...value, dir: lock, dev: st.dev, ino: st.ino };
}

export function releaseLock(lock) {
  const current = readLock(lock.root);
  if (current.token !== lock.token || current.dev !== lock.dev || current.ino !== lock.ino)
    throw Error("OPERATION_LOCK_CHANGED");
  fs.unlinkSync(path.join(lock.dir, "owner.json"));
  fs.rmdirSync(lock.dir);
}

export function acquireLock(root, action, owner, recoverStale = false) {
  const dir = controlDirectory(root, true);
  const lockDir = path.join(dir, "operation.lock");
  try { fs.mkdirSync(lockDir, { mode: 0o700 }); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    const old = readLock(root);
    if (sameProcess(old.owner, processTable().get(old.owner.pid))) throw Error("HUB_OPERATION_ALREADY_IN_PROGRESS");
    if (!recoverStale) throw Error("STALE_OPERATION_LOCK_ADMIN_REVIEW_REQUIRED");
    fs.copyFileSync(path.join(old.dir, "owner.json"), path.join(dir, `stale-lock-${randomUUID()}.json`), fs.constants.COPYFILE_EXCL);
    releaseLock(old);
    fs.mkdirSync(lockDir, { mode: 0o700 });
  }
  const value = { root, action, owner, token: randomUUID() };
  fs.writeFileSync(path.join(lockDir, "owner.json"), JSON.stringify(value), { flag: "wx", mode: 0o600 });
  return readLock(root);
}
