// Serialized for local execution. Never executes a parsed command or opens the
// receipt: only the public authorized_keys file and filesystem metadata are read.
export function diagnoseReceiptMetadata(c) {
  const fs = require("node:fs"), os = require("node:os"), crypto = require("node:crypto");
  let fd;
  try {
    if (process.platform !== "darwin" || process.getuid() === 0 ||
        os.userInfo().username !== c.account || os.homedir() !== c.home)
      throw Error("wrong_platform_account_or_home");
    const dir = fs.lstatSync(c.home + "/.ssh");
    if (!dir.isDirectory() || dir.isSymbolicLink() || dir.uid !== process.getuid())
      throw Error("unexpected_ssh_directory");
    fd = fs.openSync(c.home + "/.ssh/authorized_keys", fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const before = fs.fstatSync(fd, { bigint: true });
    if (!before.isFile() || before.size > 1048576n || before.uid !== BigInt(process.getuid()))
      throw Error("unexpected_authorized_keys");
    const buffer = Buffer.alloc(Number(before.size) + 1);
    const count = fs.readSync(fd, buffer, 0, buffer.length, 0);
    const after = fs.fstatSync(fd, { bigint: true });
    if (count !== Number(before.size) || before.size !== after.size || before.mtimeNs !== after.mtimeNs ||
        before.ctimeNs !== after.ctimeNs) throw Error("authorized_keys_changed_during_inspection");
    const suffix = " ssh-ed25519 " + c.keyBlob + " gp-rtos-receipt-reader";
    const lines = buffer.subarray(0, count).toString("utf8").split(/\r?\n/).filter(s => s.endsWith(suffix));
    if (lines.length !== 1) throw Error("expected_exactly_one_matching_rule");
    const rule = lines[0].match(/^restrict,from="([^"]*)",expiry-time="([0-9]{14}Z)",command="((?:\\.|[^"\\])*)" ssh-ed25519 [A-Za-z0-9+/=]+ gp-rtos-receipt-reader$/);
    if (!rule) throw Error("matching_rule_has_unexpected_format");
    // Match OpenSSH opt_dequote, rather than the old fixture's broad decoding.
    const command = rule[3].replace(/\\"/g, '"');
    const marker = " --input-type=commonjs -e ";
    const index = command.lastIndexOf(marker);
    const quoted = index < 0 ? "" : command.slice(index + marker.length);
    if (!quoted.startsWith("'") || !quoted.endsWith("'")) throw Error("unexpected_exporter_quoting");
    const code = quoted.slice(1, -1).replace(/'\\''/g, "'");
    if ("'" + code.replace(/'/g, "'\\''") + "'" !== quoted) throw Error("unexpected_exporter_quoting");
    const invocation = code.lastIndexOf("})(");
    if (invocation < 0 || !code.endsWith(");")) throw Error("pinned_metadata_not_found");
    const pin = JSON.parse(code.slice(invocation + 3, -2));
    if (Object.keys(pin).sort().join(",") !== "expiresAt,macIp,receiptPath,sourceIp,stamp" ||
        pin.receiptPath !== c.receiptPath || !/^\d+:\d+:\d+:\d+:\d+$/.test(pin.stamp) ||
        !Number.isSafeInteger(pin.expiresAt)) throw Error("unexpected_pinned_scope");
    const current = fs.lstatSync(c.receiptPath, { bigint: true });
    const values = [current.dev, current.ino, current.size, current.mtimeNs, current.ctimeNs].map(String);
    const expected = pin.stamp.split(":");
    const fieldNames = ["device", "inode", "size", "mtimeNs", "ctimeNs"];
    const comparisons = Object.fromEntries(fieldNames.map((name, i) => [name, {
      pinned: expected[i], current: values[i], matches: expected[i] === values[i]
    }]));
    const now = Date.now();
    const prefixHash = crypto.createHash("sha256").update(code.slice(0, invocation + 2)).digest("hex");
    const oldCommand = rule[3].replace(/\\([\\"])/g, "$1");
    const oldQuoted = oldCommand.slice(oldCommand.lastIndexOf(marker) + marker.length);
    const oldCode = oldQuoted.slice(1, -1).replace(/'\\''/g, "'");
    const oldHash = crypto.createHash("sha256").update(oldCode.slice(0, oldCode.lastIndexOf("})(") + 2)).digest("hex");
    const expiryOption = new Date(pin.expiresAt).toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z";
    process.stdout.write(JSON.stringify({
      diagnostic: "LOCAL_METADATA_ONLY", macNowUtc: new Date(now).toISOString(),
      readAttemptStartedUtc: c.attemptStartedUtc, expiresUtc: new Date(pin.expiresAt).toISOString(),
      expiredNowByMacClock: now >= pin.expiresAt,
      attemptBeforeDeadlineByWorkspaceClock: Date.parse(c.attemptStartedUtc) < pin.expiresAt,
      deadlineMatchesApproved: pin.expiresAt === c.expectedExpiry,
      keyExpiryOptionMatchesPinned: rule[2] === expiryOption,
      sourceAddressMatchesApproved: rule[1] === c.sourceIp && pin.sourceIp === c.sourceIp,
      destinationAddressMatchesApproved: pin.macIp === c.macIp,
      exporterCodeMatchesPreparedVersion: prefixHash === c.exporterPrefixSha256,
      nativeCommandDiffersFromOldFixture: command !== oldCommand,
      onlyOldFixtureDecoderMatchesPreparedVersion: prefixHash !== c.exporterPrefixSha256 && oldHash === c.exporterPrefixSha256,
      regularFile: current.isFile(), symlink: current.isSymbolicLink(),
      realPathMatches: current.isFile() && fs.realpathSync(c.receiptPath) === c.receiptPath,
      allPinnedMetadataMatchesNow: values.join(":") === pin.stamp,
      metadata: comparisons, connectionAddressCheckRetested: false,
      receiptContentsRead: false, sshAttempted: false, filesChanged: false,
      historicalCauseEstablished: false
    }) + "\n");
  } catch (error) {
    process.stderr.write("STOP: " + (/^[a-z_]+$/.test(error.message) ? error.message : "metadata_inspection_unavailable") + "\n");
    process.exitCode = 1;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
