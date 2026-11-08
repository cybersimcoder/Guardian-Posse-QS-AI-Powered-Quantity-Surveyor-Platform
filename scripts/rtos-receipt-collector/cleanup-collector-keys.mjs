// Operator-run local cleanup only. No SSH, agent access or receipt path.
export function cleanupCollectorKeys(c) {
  const fs = require("node:fs"), os = require("node:os"), crypto = require("node:crypto");
  const { execFileSync } = require("node:child_process");
  let original, temporary, backup, lockHeld = false, committed = false, backupComplete = false;
  const dir = c.home + "/.ssh", keyFile = dir + "/authorized_keys";
  const lock = dir + "/.gp-collector-cleanup.lock";
  let tempPath, backupPath;
  let report, failure;
  const stamp = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String).join(":");
  const hash = b => crypto.createHash("sha256").update(b).digest("hex");
  const read = (fd, size) => {
    const bytes = Buffer.alloc(Number(size) + 1);
    const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
    if (count !== Number(size)) throw Error("authorized_keys_changed_during_read");
    return bytes.subarray(0, count);
  };
  // Read fields without treating quoted command text or comments as key data.
  const fields = line => {
    let i = 0;
    const result = [];
    while (result.length < 3) {
      while (/[ \t\r\n]/.test(line[i] || "") && i < line.length) i++;
      if (i === line.length) break;
      const start = i;
      let quoted = false;
      while (i < line.length) {
        if (quoted && line[i] === "\\" && line[i + 1] === '"') { i += 2; continue; }
        if (line[i] === '"') quoted = !quoted;
        if (!quoted && /[ \t\r\n]/.test(line[i])) break;
        i++;
      }
      if (quoted) throw Error("ambiguous_matching_rule");
      result.push(line.slice(start, i));
      if (result.length === 2 && /^(?:ssh-|ecdsa-|sk-)/.test(result[0])) break;
    }
    return result;
  };
  try {
    if (process.platform !== "darwin" || process.getuid() === 0 ||
        os.userInfo().username !== c.account || os.homedir() !== c.home)
      throw Error("wrong_platform_account_or_home");
    if (!Array.isArray(c.keyBlobs) || c.keyBlobs.length !== 2 || new Set(c.keyBlobs).size !== 2 ||
        !c.keyBlobs.every(k => typeof k === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(k) && k.length < 256))
      throw Error("invalid_cleanup_scope");
    const host = fs.readFileSync("/etc/ssh/ssh_host_ed25519_key.pub", "utf8").trim().split(/\s+/);
    const fingerprint = "SHA256:" + crypto.createHash("sha256").update(Buffer.from(host[1] || "", "base64")).digest("base64").replace(/=+$/, "");
    if (host[0] !== "ssh-ed25519" || fingerprint !== c.hostFingerprint) throw Error("wrong_mac_host_identity");
    const directory = fs.lstatSync(dir);
    if (!directory.isDirectory() || directory.isSymbolicLink() || directory.uid !== process.getuid() ||
        (directory.mode & 0o022) !== 0) throw Error("unsafe_ssh_directory");
    try { fs.mkdirSync(lock, { mode: 0o700 }); lockHeld = true; } catch (error) {
      if (error.code === "EEXIST") throw Error("cleanup_lock_exists_review_before_retrying");
      throw error;
    }
    original = fs.openSync(keyFile, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const before = fs.fstatSync(original, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n || before.uid !== BigInt(process.getuid()) ||
        (before.mode & 0o7022n) !== 0n || before.size > 1048576n) throw Error("unsafe_authorized_keys");
    // Atomic replacement must not silently discard custom macOS access metadata.
    const inspectOptions = { maxBuffer: 16384, timeout: 5000, env: { PATH: "/usr/bin:/bin", LC_ALL: "C" } };
    const acl = execFileSync("/bin/ls", ["-lde", dir, keyFile], inspectOptions).toString();
    if (/^\s*\d+:/m.test(acl)) throw Error("custom_acl_requires_manual_review");
    if (execFileSync("/usr/bin/xattr", [keyFile], inspectOptions).toString().trim())
      throw Error("extended_attributes_require_manual_review");
    const old = read(original, before.size);
    if (stamp(fs.fstatSync(original, { bigint: true })) !== stamp(before) ||
        stamp(fs.lstatSync(keyFile, { bigint: true })) !== stamp(before))
      throw Error("authorized_keys_changed_during_read");
    const counts = [0, 0], kept = [];
    for (const line of old.toString("latin1").match(/[^\n]*(?:\n|$)/g).filter(Boolean)) {
      if (/^[ \t]*(?:#|$)/.test(line)) { kept.push(line); continue; }
      let tokens;
      try { tokens = fields(line); } catch (error) {
        if (c.keyBlobs.some(k => line.includes(k))) throw error;
        kept.push(line); continue;
      }
      const blob = tokens[0] === "ssh-ed25519" ? tokens[1] : tokens[1] === "ssh-ed25519" ? tokens[2] : undefined;
      const target = c.keyBlobs.indexOf(blob);
      if (target < 0) kept.push(line); else counts[target]++;
    }
    if (counts.some(n => n > 1)) throw Error("duplicate_collector_entries_require_review");
    const removed = counts.reduce((a, b) => a + b, 0);
    if (!removed) {
      report = { cleaned: true, removedEntries: 0, alreadyAbsent: true, filesChanged: false };
      return;
    }
    const filtered = Buffer.from(kept.join(""), "latin1");
    const id = Date.now() + "-" + crypto.randomBytes(6).toString("hex");
    tempPath = dir + "/.authorized_keys.gp-cleanup-" + id;
    temporary = fs.openSync(tempPath, fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    fs.writeFileSync(temporary, filtered);
    fs.fchownSync(temporary, Number(before.uid), Number(before.gid));
    fs.fchmodSync(temporary, Number(before.mode & 0o777n));
    fs.fsyncSync(temporary);
    backupPath = keyFile + ".gp-collector-backup-" + id;
    backup = fs.openSync(backupPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    fs.writeFileSync(backup, old); fs.fchmodSync(backup, 0o600); fs.fsyncSync(backup); backupComplete = true;
    const currentDir = fs.lstatSync(dir);
    if (currentDir.dev !== directory.dev || currentDir.ino !== directory.ino ||
        stamp(fs.lstatSync(keyFile, { bigint: true })) !== stamp(before) ||
        stamp(fs.fstatSync(original, { bigint: true })) !== stamp(before) ||
        hash(read(original, before.size)) !== hash(old))
      throw Error("authorized_keys_changed_before_replacement");
    fs.renameSync(tempPath, keyFile); committed = true; tempPath = undefined;
    const saved = fs.lstatSync(keyFile, { bigint: true }), replacement = fs.fstatSync(temporary, { bigint: true });
    if (saved.dev !== replacement.dev || saved.ino !== replacement.ino ||
        saved.uid !== before.uid || saved.gid !== before.gid ||
        (saved.mode & 0o777n) !== (before.mode & 0o777n) ||
        hash(read(temporary, saved.size)) !== hash(filtered))
      throw Error("replacement_changed_review_backup");
    report = { cleaned: true, removedEntries: removed,
      removedPerCollectorKey: counts, otherEntryBytesPreserved: true,
      ownerGroupAndModePreserved: true, backupFile: backupPath, backupComplete,
      receiptContentsRead: false, sshAttempted: false, servicesRestarted: false };
  } catch (error) {
    failure = { stopped: true,
      error: /^[a-z_]+$/.test(error.message) ? error.message : "local_cleanup_check_failed",
      cleanupCommitted: committed, backupFile: backupComplete ? backupPath : null, backupComplete };
    process.exitCode = 1;
  } finally {
    try {
      for (const fd of [original, temporary, backup]) if (fd !== undefined) fs.closeSync(fd);
      if (tempPath && temporary !== undefined) fs.unlinkSync(tempPath);
      if (lockHeld) fs.rmdirSync(lock);
    } catch {
      failure = failure || { stopped: true, error: "local_handle_cleanup_failed",
        cleanupCommitted: committed, backupFile: backupComplete ? backupPath : null, backupComplete };
      process.exitCode = 1;
    }
    if (failure) process.stderr.write(JSON.stringify(failure) + "\n");
    else if (report) process.stdout.write(JSON.stringify(report) + "\n");
  }
}
