import { isIP } from 'node:net';

// These self-contained functions are serialized into the operator-reviewed
// installer / OpenSSH forced command. Only standard Node modules are used.
export function exportReceipt(c) {
  const fs = require("node:fs"), crypto = require("node:crypto");
  let fd;
  const stamp = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String).join(":");
  try {
    if (Date.now() >= c.expiresAt || process.env.SSH_ORIGINAL_COMMAND !== "gp-rtos-receipt-v1")
      throw Error("command_or_expiry");
    const peer = (process.env.SSH_CONNECTION || "").trim().split(/\s+/);
    if (peer.length !== 4 || peer[0] !== c.sourceIp || peer[2] !== c.macIp)
      throw Error("connection_scope");
    fd = fs.openSync(c.receiptPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const before = fs.fstatSync(fd, { bigint: true });
    if (!before.isFile() || stamp(before) !== c.stamp || before.size > 65536n)
      throw Error("receipt_identity_or_metadata_changed");
    const bytes = Buffer.alloc(Number(before.size) + 1);
    const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
    const after = fs.fstatSync(fd, { bigint: true });
    if (count !== Number(before.size) || stamp(after) !== c.stamp || Date.now() >= c.expiresAt)
      throw Error("receipt_changed_during_read");
    const content = bytes.subarray(0, count);
    process.stdout.write(JSON.stringify({
      kind: "gp-rtos-receipt-export-v1", sourcePath: c.receiptPath, bytes: count,
      sha256: crypto.createHash("sha256").update(content).digest("hex"),
      contentBase64: content.toString("base64"), receiptVerification: "NOT_VERIFIED"
    }) + "\n");
  } catch {
    process.stderr.write("DENIED: receipt-only scope, identity or expiry check failed.\n");
    process.exitCode = 1;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}

export function installReceiptKey(c, exporterSource) {
  const fs = require("node:fs"), os = require("node:os"), crypto = require("node:crypto");
  let fd;
  const stamp = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String).join(":");
  const shellQuote = s => "'" + s.replace(/'/g, "'\\''") + "'";
  // OpenSSH opt_dequote only unescapes backslash-double-quote, not backslashes.
  const optionQuote = s => s.replace(/"/g, '\\"');
  try {
    if (process.platform !== "darwin" || process.getuid() === 0 ||
        os.userInfo().username !== c.account || os.homedir() !== c.home)
      throw Error("wrong_platform_account_or_home");
    const remaining = c.expiresAt - Date.now();
    if (remaining < 30000 || remaining > 900000) throw Error("expired_or_clock_out_of_range");
    const host = fs.readFileSync("/etc/ssh/ssh_host_ed25519_key.pub", "utf8").trim().split(/\s+/);
    const fingerprint = "SHA256:" + crypto.createHash("sha256").update(Buffer.from(host[1] || "", "base64")).digest("base64").replace(/=+$/, "");
    if (host[0] !== "ssh-ed25519" || fingerprint !== c.hostFingerprint) throw Error("wrong_mac_host_identity");
    if (fs.realpathSync(c.receiptPath) !== c.receiptPath) throw Error("symlinked_receipt_path");
    const receipt = fs.lstatSync(c.receiptPath, { bigint: true });
    if (!receipt.isFile() || receipt.size !== BigInt(c.expectedBytes) ||
        receipt.mtimeNs / 1000000000n !== BigInt(c.expectedMtime))
      throw Error("receipt_metadata_changed_since_operator_check");
    if (c.expectedStamp !== undefined && stamp(receipt) !== c.expectedStamp)
      throw Error("receipt_identity_changed_since_operator_check");
    const pinned = { receiptPath: c.receiptPath, sourceIp: c.sourceIp, macIp: c.macIp,
      stamp: stamp(receipt), expiresAt: c.expiresAt };
    const code = "(" + exporterSource.replace(/[\r\n]+/g, " ") + ")(" + JSON.stringify(pinned) + ");";
    const command = '/usr/bin/env -i HOME=' + shellQuote(c.home) +
      ' PATH=/usr/bin:/bin SSH_CONNECTION="$SSH_CONNECTION" SSH_ORIGINAL_COMMAND="$SSH_ORIGINAL_COMMAND" ' +
      shellQuote(c.nodePath) + " --input-type=commonjs -e " + shellQuote(code);
    const expiry = new Date(c.expiresAt).toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z";
    const line = 'restrict,from="' + c.sourceIp + '",expiry-time="' + expiry +
      '",command="' + optionQuote(command) + '" ' + c.publicKey.trim();
    if (Buffer.byteLength(line) > 7800 || /[\r\n\0]/.test(line)) throw Error("invalid_authorized_key_line");
    const sshDir = c.home + "/.ssh", keyFile = sshDir + "/authorized_keys";
    if (!fs.existsSync(sshDir)) fs.mkdirSync(sshDir, { mode: 0o700 });
    const directory = fs.lstatSync(sshDir);
    if (!directory.isDirectory() || directory.isSymbolicLink() ||
        directory.uid !== process.getuid() || (directory.mode & 0o022) !== 0)
      throw Error("unsafe_ssh_directory");
    fd = fs.openSync(keyFile, fs.constants.O_RDWR | fs.constants.O_APPEND |
      fs.constants.O_CREAT | fs.constants.O_NOFOLLOW, 0o600);
    const before = fs.fstatSync(fd, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n || before.uid !== BigInt(process.getuid()) ||
        (before.mode & 0o022n) !== 0n || before.size > 1048576n)
      throw Error("unsafe_authorized_keys");
    const old = Buffer.alloc(Number(before.size));
    if (old.length && fs.readSync(fd, old, 0, old.length, 0) !== old.length) throw Error("authorized_keys_short_read");
    if (old.toString().includes(c.publicKey.trim().split(/\s+/)[1])) throw Error("key_already_present_review_existing_scope");
    if (stamp(fs.fstatSync(fd, { bigint: true })) !== stamp(before)) throw Error("authorized_keys_changed");
    if (stamp(fs.lstatSync(c.receiptPath, { bigint: true })) !== pinned.stamp) throw Error("receipt_changed");
    const addition = Buffer.from((old.length && old[old.length - 1] !== 10 ? "\n" : "") + line + "\n");
    if (fs.writeSync(fd, addition) !== addition.length) throw Error("key_append_incomplete");
    fs.fsyncSync(fd);
    const saved = fs.lstatSync(keyFile, { bigint: true });
    if (saved.dev !== before.dev || saved.ino !== before.ino) throw Error("authorized_keys_replaced_review_result");
    process.stdout.write(JSON.stringify({ installed: true, sourceIp: c.sourceIp,
      receiptPath: c.receiptPath, expiresUtc: new Date(c.expiresAt).toISOString(),
      maxReceiptBytes: 65536, fileIdentityPinned: true, receiptContentsRead: false,
      existingKeysReplaced: false, serviceRestarted: false }) + "\n");
  } catch (error) {
    process.stderr.write("STOP: " + (/^[a-z_]+$/.test(error.message) ? error.message : "local_installation_check_failed") +
      ". If an append was reported incomplete or replaced, review authorized_keys before retrying.\n");
    process.exitCode = 1;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}

export function makeInstaller(c) {
  if (![c.home, c.nodePath, c.receiptPath].every(p => typeof p === 'string' && p.startsWith('/') && !/[\r\n\0]/.test(p)) ||
      !/^[a-z_][a-z0-9_-]*$/.test(c.account) || c.home !== `/Users/${c.account}` ||
      !c.nodePath.startsWith(`${c.home}/`) || !c.receiptPath.startsWith(`${c.home}/`) ||
      ![c.sourceIp, c.macIp].every(ip => isIP(ip) === 4 && ip.startsWith('100.') &&
        Number(ip.split('.')[1]) >= 64 && Number(ip.split('.')[1]) <= 127) ||
      !/^ssh-ed25519 [A-Za-z0-9+/]+={0,2} gp-rtos-receipt-reader$/.test(c.publicKey.trim()) ||
      !/^SHA256:[A-Za-z0-9+/]{43}$/.test(c.hostFingerprint) ||
      !Number.isSafeInteger(c.expiresAt) || !Number.isSafeInteger(c.expectedBytes) ||
      c.expectedBytes < 1 || c.expectedBytes > 65536 || !Number.isSafeInteger(c.expectedMtime) ||
      (c.expectedStamp !== undefined && (typeof c.expectedStamp !== 'string' || !/^\d+:\d+:\d+:\d+:\d+$/.test(c.expectedStamp))))
    throw new Error('invalid_receipt_installation_scope');
  return `(${installReceiptKey.toString()})(${JSON.stringify(c)},${JSON.stringify(exportReceipt.toString())});\n`;
}
