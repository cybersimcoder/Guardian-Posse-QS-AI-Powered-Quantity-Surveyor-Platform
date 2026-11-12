// Serialize for operator-run, read-only Mac inspection. No network or key discovery.
export function inspectReceiptSigning(c) {
  const fs = require("node:fs"), os = require("node:os"), crypto = require("node:crypto");
  let fd;
  const stamp = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String).join(":");
  const exact = (o, names) => o && typeof o === "object" && !Array.isArray(o) &&
    Object.keys(o).sort().join(",") === names.split(",").sort().join(",");
  const hex = s => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
  const uint = n => Number.isSafeInteger(n) && n >= 0 && n <= 4294967295;
  try {
    if (process.platform !== "darwin" || process.getuid() === 0 ||
        os.userInfo().username !== c.account || os.homedir() !== c.home)
      throw Error("wrong_platform_account_or_home");
    if (!hex(c.expectedSha256) || !/^\d+:\d+:\d+:\d+:\d+$/.test(c.expectedStamp) ||
        !c.receiptPath.startsWith(c.home + "/") || !Number.isSafeInteger(c.expectedBytes) ||
        c.expectedBytes < 1 || c.expectedBytes > 65536) throw Error("invalid_inspection_scope");
    const host = fs.readFileSync("/etc/ssh/ssh_host_ed25519_key.pub", "utf8").trim().split(/\s+/);
    const fingerprint = "SHA256:" + crypto.createHash("sha256").update(Buffer.from(host[1] || "", "base64"))
      .digest("base64").replace(/=+$/, "");
    if (host[0] !== "ssh-ed25519" || fingerprint !== c.hostFingerprint) throw Error("wrong_mac_host_identity");
    if (fs.realpathSync(c.receiptPath) !== c.receiptPath) throw Error("receipt_path_alias");
    fd = fs.openSync(c.receiptPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const before = fs.fstatSync(fd, { bigint: true });
    if (!before.isFile() || before.uid !== BigInt(process.getuid()) || before.nlink !== 1n ||
        (before.mode & 0o022n) !== 0n || before.size !== BigInt(c.expectedBytes) ||
        stamp(before) !== c.expectedStamp) throw Error("receipt_identity_changed");
    const bytes = Buffer.alloc(c.expectedBytes + 1);
    const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
    if (count !== c.expectedBytes || stamp(fs.fstatSync(fd, { bigint: true })) !== c.expectedStamp ||
        stamp(fs.lstatSync(c.receiptPath, { bigint: true })) !== c.expectedStamp)
      throw Error("receipt_changed_during_read");
    const body = bytes.subarray(0, count);
    if (crypto.createHash("sha256").update(body).digest("hex") !== c.expectedSha256)
      throw Error("historical_checksum_mismatch");
    const d = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
    if (!exact(d, "harness,version,scheduler,codec,gpIp,honesty,receipts,epochSeal,sovereigntyDeclaration,summary") ||
        d.harness !== "gp-rtos-native" || d.version !== "1.0" ||
        d.scheduler !== "FreeRTOS-11.1.0-GCC-POSIX" || d.codec !== "NC2-LZ77" ||
        d.honesty !== "POSIX simulator port on build host (pthreads). NOT on-target, NOT WCET, NOT cert." ||
        typeof d.gpIp !== "string" || !Array.isArray(d.receipts) ||
        !d.receipts.length || d.receipts.length > 256 ||
        !exact(d.summary, "payloads,pass,fail,result") ||
        ![d.summary.payloads, d.summary.pass, d.summary.fail].every(uint) ||
        !["PASS", "FAIL"].includes(d.summary.result)) throw Error("unrecognized_receipt_schema");
    const tags = [];
    for (const row of d.receipts) {
      if (!exact(row, "payloadIndex,originalBytes,compressedBytes,savePct,roundtripValid,encodeReceipt,decodeReceipt") ||
          ![row.payloadIndex, row.originalBytes, row.compressedBytes].every(uint) ||
          !Number.isFinite(row.savePct) || typeof row.roundtripValid !== "boolean")
        throw Error("unrecognized_receipt_row");
      tags.push(row.encodeReceipt, row.decodeReceipt);
    }
    tags.push(d.epochSeal, d.sovereigntyDeclaration);
    let demoMatches = 0;
    for (const r of tags) {
      if (!exact(r, "id,algo,direction,inputHash,outputHash,inputSize,outputSize,prevTag,tag,tsMs") ||
          typeof r.id !== "string" || r.id.length > 128 ||
          typeof r.algo !== "string" || !/^[A-Z0-9+-]{1,31}$/.test(r.algo) ||
          !["ENCODE", "DECODE", "EPOCH", "SOVEREIGNTY"].includes(r.direction) ||
          ![r.inputHash, r.outputHash, r.tag].every(hex) ||
          !(r.prevTag === "genesis" || hex(r.prevTag)) ||
          !uint(r.inputSize) || !uint(r.outputSize) || !Number.isSafeInteger(r.tsMs) || r.tsMs < 0)
        throw Error("unrecognized_hmac_tag");
      // Exact gp_crta.c build_tag_material field order, excluding its trailing NUL.
      const material = [r.algo, r.direction, r.inputHash, r.outputHash,
        r.inputSize, r.outputSize, r.prevTag, r.tsMs].join("|");
      if (Buffer.byteLength(material) >= 512) throw Error("hmac_material_out_of_bounds");
      // Public demo constant ONLY. Never consult an environment key or key file.
      const demoTag = crypto.createHmac("sha256", Buffer.alloc(32)).update(material).digest("hex");
      if (crypto.timingSafeEqual(Buffer.from(demoTag, "hex"), Buffer.from(r.tag, "hex"))) demoMatches++;
    }
    if (stamp(fs.fstatSync(fd, { bigint: true })) !== c.expectedStamp ||
        stamp(fs.lstatSync(c.receiptPath, { bigint: true })) !== c.expectedStamp)
      throw Error("receipt_changed_during_inspection");
    process.stdout.write(JSON.stringify({
      status: "LOCAL_SIGNING_FORMAT_INSPECTED", historicalBytesMatched: true,
      format: "GP_HARNESS_V1_HMAC_SHA256", hmacTagsInspected: tags.length,
      publicDemoKeyMatchingTags: demoMatches, allTagsMatchPublicDemoKey: demoMatches === tags.length,
      asymmetricSignatureInRecognizedSchema: false, signatureVerification: "NOT_PERFORMED",
      trustedSignerEstablished: false, hmacSecretKeyVerification: "NOT_PERFORMED",
      chainLinkVerification: "NOT_PERFORMED", wholeDocumentAuthentication: "NOT_ESTABLISHED",
      detachedSignaturesInspected: false, hardwareTimingQualification: "NOT_ESTABLISHED",
      receiptContentsReadLocally: true, rawReceiptDisclosed: false, secretOrSigningKeyRead: false,
      publicHostIdentityRead: true, filesWritten: false, sshAttempted: false,
      networkAttempted: false, harnessExecuted: false
    }) + "\n");
  } catch (error) {
    process.stderr.write(JSON.stringify({ stopped: true,
      error: /^[a-z_]+$/.test(error.message) ? error.message : "local_signing_inspection_failed",
      signatureVerification: "NOT_PERFORMED", filesWritten: false,
      sshAttempted: false, networkAttempted: false, harnessExecuted: false }) + "\n");
    process.exitCode = 1;
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
