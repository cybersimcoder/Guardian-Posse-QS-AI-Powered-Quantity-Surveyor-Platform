#!/usr/bin/env node
/*
 * gp-seal — sign a harness run with a YubiKey 5 FIPS (PIV slot 9c, touch every
 * time) and verify it later with no secret.
 *
 *   node gp-seal.mjs enroll <enrollment.json>
 *   node gp-seal.mjs sign   <run.json> <enrollment.json>   (writes <run.json>.seal.json)
 *   node gp-seal.mjs verify <run.json> <enrollment.json>
 *
 * A run's seal counts only when `verify` says VALID. The signature covers the
 * exact bytes of the run file. The enrollment file names the one key the
 * verifier accepts, so the verifier must keep its own trusted copy of it.
 *
 * Needs yubico-piv-tool (GP_PIV_TOOL overrides the path). No npm packages.
 */
import { createHash, createHmac, timingSafeEqual, verify as verifySignature, X509Certificate } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/* SHA-256 fingerprint of "Yubico Attestation Root 1". */
const YUBICO_ROOT_SHA256 =
  "62:76:0C:6A:6E:F9:16:79:F4:54:C8:90:2B:80:FD:00:98:25:B3:F2:5D:A9:0F:1F:BA:CE:2E:C6:58:6C:D5:A8";
/* The firmware Yubico lists for FIPS 140-3 (CMVP certificate #5291). */
const REQUIRED_FIRMWARE = "5.7.4";
const OID = {
  firmware: "1.3.6.1.4.1.41482.3.3",
  serial: "1.3.6.1.4.1.41482.3.7",
  policy: "1.3.6.1.4.1.41482.3.8",
  formFactor: "1.3.6.1.4.1.41482.3.9",
  fips: "1.3.6.1.4.1.41482.3.10",
};

class SealError extends Error {}
const need = (ok, message) => { if (!ok) throw new SealError(message); };

/* ── X.509 extensions: walk the DER structure, never search raw bytes ────── */
function derItems(buf) {
  const items = [];
  for (let at = 0; at < buf.length;) {
    const tag = buf[at];
    let length = buf[at + 1], head = 2;
    if (length & 0x80) {
      const n = length & 0x7f;
      need(n >= 1 && n <= 3, "malformed certificate");
      length = 0;
      for (let i = 0; i < n; i++) length = length * 256 + buf[at + 2 + i];
      head += n;
    }
    need(at + head + length <= buf.length, "malformed certificate");
    items.push({ tag, value: buf.subarray(at + head, at + head + length) });
    at += head + length;
  }
  return items;
}

function oidText(bytes) {
  const parts = [];
  let value = 0;
  for (const b of bytes) {
    value = value * 128 + (b & 0x7f);
    if (!(b & 0x80)) { parts.push(value); value = 0; }
  }
  const first = Math.min(2, Math.floor(parts[0] / 40));
  return [first, parts[0] - first * 40, ...parts.slice(1)].join(".");
}

function extensions(cert) {
  const tbs = derItems(derItems(cert.raw)[0].value)[0];
  const wrapper = derItems(tbs.value).find(item => item.tag === 0xa3);
  const found = new Map();
  if (!wrapper) return found;
  for (const ext of derItems(derItems(wrapper.value)[0].value)) {
    const fields = derItems(ext.value);
    const id = oidText(fields[0].value);
    need(!found.has(id), "certificate repeats an extension");
    found.set(id, fields[fields.length - 1].value);
  }
  return found;
}

/* ── Pinned Yubico certificates ──────────────────────────────────────────── */
function pemList(text) {
  return (text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [])
    .map(pem => new X509Certificate(pem));
}

export function yubicoTrust() {
  const read = name => readFileSync(fileURLToPath(new URL(`./pki/${name}`, import.meta.url)), "utf8");
  const [root] = pemList(read("yubico-attestation-root-1.pem"));
  need(root && root.fingerprint256 === YUBICO_ROOT_SHA256, "the pinned Yubico root has been altered");
  return { root, intermediates: pemList(read("yubico-intermediate.pem")) };
}

const commonName = cert => cert.subject.split("\n").find(l => l.startsWith("CN="))?.slice(3) ?? "";

function signedBy(cert, issuer) {
  const now = Date.now();
  return cert.issuer === issuer.subject && cert.verify(issuer.publicKey) &&
    Date.parse(cert.validFrom) <= now && now <= Date.parse(cert.validTo);
}

/*
 * The chain is fixed at exactly this shape:
 *   attestation <- slot f9 <- "PIV Attestation" CA <- Intermediate <- Root
 * Allowing any longer chain would let a key held on a genuine YubiKey sign a
 * forged attestation for a software key.
 */
export function checkEnrollment(enrollment, trust = yubicoTrust()) {
  need(enrollment?.schema === "gp.seal.enrollment.v1", "not an enrollment file");
  const leaf = new X509Certificate(enrollment.attestation);
  const device = new X509Certificate(enrollment.device);

  const pivCa = trust.intermediates.find(c =>
    /^Yubico PIV Attestation \S+ \d+$/.test(commonName(c)) && signedBy(device, c));
  need(pivCa, "device certificate was not issued by a Yubico PIV attestation CA");
  const middle = trust.intermediates.find(c =>
    /^Yubico Attestation Intermediate \S+ \d+$/.test(commonName(c)) && c.ca && signedBy(pivCa, c));
  need(pivCa.ca && middle && signedBy(middle, trust.root), "chain does not reach the pinned Yubico root");
  need(signedBy(leaf, device), "key attestation was not signed by that device");
  need(commonName(leaf) === "YubiKey PIV Attestation 9c", "attestation is not for slot 9c");
  need(leaf.publicKey.asymmetricKeyType === "ec" &&
    leaf.publicKey.asymmetricKeyDetails.namedCurve === "secp384r1", "key is not ECC P-384");

  const ext = extensions(leaf);
  const policy = ext.get(OID.policy), firmware = ext.get(OID.firmware),
    formFactor = ext.get(OID.formFactor), serial = ext.get(OID.serial);
  need(policy?.length === 2 && firmware?.length === 3 && formFactor?.length === 1 && serial,
    "attestation is missing Yubico details");
  need(policy[1] === 0x02, "touch policy is not 'always'");
  need(policy[0] === 0x02 || policy[0] === 0x03, "the key can sign without a PIN");
  need([...firmware].join(".") === REQUIRED_FIRMWARE, `firmware is not ${REQUIRED_FIRMWARE}`);
  need(formFactor[0] & 0x80, "this is not a FIPS series YubiKey");
  need(extensions(device).has(OID.fips), "device certificate has no FIPS certified marker");

  return {
    publicKey: leaf.publicKey,
    serial: BigInt("0x" + derItems(serial)[0].value.toString("hex")).toString(),
    publicKeySha256: createHash("sha256")
      .update(leaf.publicKey.export({ type: "spki", format: "der" })).digest("hex"),
  };
}

/* ── Is this run one that may be sealed at all? ──────────────────────────── */
export function checkRun(bytes) {
  let run;
  try { run = JSON.parse(bytes.toString("utf8")); } catch { throw new SealError("run file is not JSON"); }
  const s = run?.summary;
  need(run?.harness === "gp-rtos-native", "not a harness run");
  need(s?.result === "PASS" && s.fail === 0 && s.payloads > 0 && s.pass === s.payloads,
    "the run did not pass; it cannot be sealed");
  need(Array.isArray(run.receipts) && run.receipts.length === s.payloads, "receipts are missing");
  need(run.epochSeal && run.sovereigntyDeclaration, "the harness withheld the seal");
  return run;
}

/* Recheck every software tag, so only receipts made with this key are sealed. */
export function checkTags(run, keyHex) {
  need(/^[0-9a-fA-F]{64}$/.test(keyHex ?? "") && !/^0+$/.test(keyHex),
    "set GP_CRTA_HMAC_KEY_HEX to the key used for this run");
  const key = Buffer.from(keyHex, "hex");
  const all = [
    ...run.receipts.flatMap(r => [r.encodeReceipt, r.decodeReceipt]),
    run.epochSeal, run.sovereigntyDeclaration,
  ];
  for (const r of all) {
    const material = [r?.algo, r?.direction, r?.inputHash, r?.outputHash,
      r?.inputSize, r?.outputSize, r?.prevTag, r?.tsMs].join("|");
    const expected = Buffer.from(createHmac("sha256", key).update(material).digest("hex"));
    const actual = Buffer.from(String(r?.tag));
    need(actual.length === expected.length && timingSafeEqual(actual, expected),
      `receipt ${r?.id} does not match the key`);
  }
}

/* ── YubiKey access ──────────────────────────────────────────────────────── */
function pivTool(tool, args, interactive) {
  const r = spawnSync(tool, args, {
    encoding: "utf8", timeout: 120_000,
    stdio: interactive ? "inherit" : ["inherit", "pipe", "inherit"],
  });
  need(!r.error && r.status === 0, `${tool} failed; is the YubiKey connected?`);
  return r.stdout ?? "";
}

export function enroll({ tool, trust }) {
  const cert = args => {
    const [found] = pemList(pivTool(tool, args));
    need(found, "the YubiKey returned no certificate");
    return found.toString();
  };
  const enrollment = {
    schema: "gp.seal.enrollment.v1",
    attestation: cert(["-a", "attest", "-s", "9c"]),     /* fails for imported keys */
    device: cert(["-a", "read-certificate", "-s", "f9"]),
  };
  return { enrollment, key: checkEnrollment(enrollment, trust) };
}

/* The signature must verify against the enrolled key over these exact bytes. */
export function verifyRun({ runBytes, seal, enrollment, trust }) {
  const key = checkEnrollment(enrollment, trust);
  need(seal?.schema === "gp.seal.v1" && typeof seal.signature === "string", "not a seal file");
  need(verifySignature("sha384", runBytes, key.publicKey, Buffer.from(seal.signature, "base64")),
    "signature does not match this run and the enrolled key");
  checkRun(runBytes);
  return key;
}

export function signRun({ runBytes, enrollment, hmacKeyHex, tool, trust }) {
  checkEnrollment(enrollment, trust);
  checkTags(checkRun(runBytes), hmacKeyHex);
  const dir = mkdtempSync(join(tmpdir(), "gp-seal-"));
  try {
    const input = join(dir, "run"), output = join(dir, "sig");
    writeFileSync(input, runBytes, { mode: 0o600 });   /* sign exactly what was checked */
    process.stderr.write("Enter the PIV PIN, then TOUCH the YubiKey when it flashes.\n");
    pivTool(tool, ["-a", "verify-pin", "--sign", "-s", "9c", "-A", "ECCP384",
      "-H", "SHA384", "-i", input, "-o", output], true);
    const seal = { schema: "gp.seal.v1", signature: readFileSync(output).toString("base64") };
    verifyRun({ runBytes, seal, enrollment, trust });  /* never write a seal that fails */
    return seal;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/* ── Command line ────────────────────────────────────────────────────────── */
function main([command, first, second]) {
  const tool = process.env.GP_PIV_TOOL || "yubico-piv-tool";
  const json = path => JSON.parse(readFileSync(path, "utf8"));
  if (command === "enroll" && first && !second) {
    const { enrollment, key } = enroll({ tool });
    writeFileSync(first, JSON.stringify(enrollment, null, 2) + "\n", { flag: "wx" });
    console.log(`ENROLLED serial ${key.serial}\npublic key sha256 ${key.publicKeySha256}`);
  } else if (command === "sign" && first && second) {
    const seal = signRun({ runBytes: readFileSync(first), enrollment: json(second),
      hmacKeyHex: process.env.GP_CRTA_HMAC_KEY_HEX, tool });
    writeFileSync(`${first}.seal.json`, JSON.stringify(seal) + "\n");
    console.log(`SIGNED ${first}.seal.json`);
  } else if (command === "verify" && first && second) {
    const key = verifyRun({ runBytes: readFileSync(first),
      seal: json(`${first}.seal.json`), enrollment: json(second) });
    console.log(`VALID signed by YubiKey serial ${key.serial}`);
  } else {
    console.error("usage: gp-seal.mjs enroll <enrollment.json> | sign <run.json> <enrollment.json> | verify <run.json> <enrollment.json>");
    process.exitCode = 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(`INVALID: ${error.message}`); process.exitCode = 1; }
}
