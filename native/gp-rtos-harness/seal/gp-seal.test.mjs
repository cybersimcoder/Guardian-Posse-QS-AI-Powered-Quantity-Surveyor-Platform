/*
 * Tests with a stand-in PKI and a fake yubico-piv-tool, built with openssl.
 * They exercise every check; they are NOT a test against a real YubiKey.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, X509Certificate } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkEnrollment, checkRun, checkTags, enroll, signRun, verifyRun, yubicoTrust } from "./gp-seal.mjs";

const dir = mkdtempSync(join(tmpdir(), "gp-seal-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const path = name => join(dir, name);
const ssl = (...args) => execFileSync("openssl", args, { stdio: ["ignore", "pipe", "pipe"] });
const key = (name, curve = "secp384r1") =>
  ssl("genpkey", "-algorithm", "EC", "-pkeyopt", `ec_paramgen_curve:${curve}`, "-out", path(`${name}.key`));

function cert(name, cn, issuer, extensions = [], ca = false) {
  key(name);
  const ext = [`basicConstraints=critical,CA:${ca ? "TRUE" : "FALSE"}`, ...extensions];
  writeFileSync(path(`${name}.ext`), ext.join("\n") + "\n");
  ssl("req", "-new", "-key", path(`${name}.key`), "-subj", `/CN=${cn}`, "-out", path(`${name}.csr`));
  const signer = issuer
    ? ["-CA", path(`${issuer}.pem`), "-CAkey", path(`${issuer}.key`), "-CAcreateserial"]
    : ["-signkey", path(`${name}.key`)];
  ssl("x509", "-req", "-in", path(`${name}.csr`), ...signer, "-days", "3", "-sha384",
    "-extfile", path(`${name}.ext`), "-out", path(`${name}.pem`));
  return readFileSync(path(`${name}.pem`), "utf8");
}

const yk = (n, hex) => `1.3.6.1.4.1.41482.3.${n}=DER:${hex}`;
const details = ({ pin = "03", touch = "02", firmware = "05:07:04", form = "83" } = {}) =>
  [yk(3, firmware), yk(7, "02:03:01:e2:40"), yk(8, `${pin}:${touch}`), yk(9, form)];

cert("root", "Test Root", null, [], true);
cert("middle", "Yubico Attestation Intermediate A 1", "root", [], true);
cert("piv", "Yubico PIV Attestation A 1", "middle", [], true);
const device = cert("f9", "Test device", "piv", [yk(10, "01:01:ff")], true);
const attestation = cert("leaf", "YubiKey PIV Attestation 9c", "f9", details());
const load = name => new X509Certificate(readFileSync(path(`${name}.pem`)));
const trust = { root: load("root"), intermediates: [load("middle"), load("piv")] };
const enrollment = { schema: "gp.seal.enrollment.v1", attestation, device };

/* Fake tool: the leaf key stands in for slot 9c. */
const tool = path("fake-piv-tool");
writeFileSync(tool, `#!/bin/sh
case "$*" in
  *attest*) cat "${path("leaf.pem")}" ;;
  *read-certificate*) cat "${path("f9.pem")}" ;;
  *--sign*) while [ $# -gt 0 ]; do case "$1" in -i) in=$2;; -o) out=$2;; esac; shift; done
     openssl dgst -sha384 -sign "${path("leaf.key")}" -out "$out" "$in" ;;
  *) exit 1 ;;
esac
`);
chmodSync(tool, 0o755);

const hmacKeyHex = "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20";
function receipt(id) {
  const r = { id, algo: "A", direction: "D", inputHash: "i", outputHash: "o",
    inputSize: 1, outputSize: 1, prevTag: "genesis", tsMs: 5 };
  r.tag = createHmac("sha256", Buffer.from(hmacKeyHex, "hex"))
    .update(`A|D|i|o|1|1|genesis|5`).digest("hex");
  return r;
}
const goodRun = () => ({ harness: "gp-rtos-native",
  receipts: [{ encodeReceipt: receipt("e"), decodeReceipt: receipt("d") }],
  epochSeal: receipt("s"), sovereigntyDeclaration: receipt("sd"),
  summary: { payloads: 1, pass: 1, fail: 0, result: "PASS" } });
const bytes = run => Buffer.from(JSON.stringify(run));

test("enroll, sign and verify a passing run", () => {
  assert.equal(enroll({ tool, trust }).key.serial, "123456");
  const runBytes = bytes(goodRun());
  const seal = signRun({ runBytes, enrollment, hmacKeyHex, tool, trust });
  assert.equal(verifyRun({ runBytes, seal, enrollment, trust }).serial, "123456");

  const altered = Buffer.from(runBytes);
  altered[altered.indexOf("PASS")] = 0x42;
  assert.throws(() => verifyRun({ runBytes: altered, seal, enrollment, trust }), /signature/);
  const reformatted = Buffer.concat([runBytes, Buffer.from("\n")]);
  assert.throws(() => verifyRun({ runBytes: reformatted, seal, enrollment, trust }), /signature/);
});

test("a signature from any other key is rejected", () => {
  const runBytes = bytes(goodRun());
  key("other");
  writeFileSync(path("run"), runBytes);
  ssl("dgst", "-sha384", "-sign", path("other.key"), "-out", path("sig"), path("run"));
  const seal = { schema: "gp.seal.v1", signature: readFileSync(path("sig")).toString("base64") };
  assert.throws(() => verifyRun({ runBytes, seal, enrollment, trust }), /signature/);
});

test("faulty, withheld or unrelated runs are never signed", () => {
  const cases = [
    r => { r.summary.result = "FAIL"; }, r => { r.summary.fail = 1; },
    r => { r.epochSeal = null; }, r => { r.sovereigntyDeclaration = null; },
    r => { r.receipts = []; }, r => { r.harness = "x"; },
  ];
  for (const change of cases) {
    const run = goodRun(); change(run);
    assert.throws(() => checkRun(bytes(run)));
  }
  const edited = goodRun();
  edited.receipts[0].encodeReceipt.outputSize = 2;
  assert.throws(() => checkTags(edited, hmacKeyHex), /does not match/);
  assert.throws(() => checkTags(goodRun(), ""), /GP_CRTA_HMAC_KEY_HEX/);
  assert.throws(() => checkTags(goodRun(), "0".repeat(64)), /GP_CRTA_HMAC_KEY_HEX/);
});

test("keys without touch, PIN, FIPS hardware or the listed firmware are refused", () => {
  const cases = [
    [{ touch: "01" }, /touch/], [{ touch: "03" }, /touch/], [{ pin: "01" }, /PIN/],
    [{ firmware: "05:04:03" }, /firmware/], [{ form: "03" }, /FIPS series/],
  ];
  cases.forEach(([options, message], i) => {
    const bad = cert(`bad${i}`, "YubiKey PIV Attestation 9c", "f9", details(options));
    assert.throws(() => checkEnrollment({ ...enrollment, attestation: bad }, trust), message);
  });
  const plain = cert("plain", "Plain device", "piv", [], true);
  const onPlain = cert("onplain", "YubiKey PIV Attestation 9c", "plain", details());
  assert.throws(() => checkEnrollment({ ...enrollment, device: plain, attestation: onPlain }, trust), /FIPS certified/);
});

test("forged and foreign chains are refused", () => {
  /* a key that really is on a device signs an attestation for a software key */
  const forged = cert("forged", "YubiKey PIV Attestation 9c", "leaf", details());
  assert.throws(() => checkEnrollment({ ...enrollment, attestation: forged }, trust), /that device/);
  assert.throws(() => checkEnrollment({ ...enrollment, device: attestation, attestation: forged }, trust), /PIV attestation CA/);
  /* the same stand-in chain must fail against the real pinned Yubico root */
  assert.equal(yubicoTrust().intermediates.length > 0, true);
  assert.throws(() => checkEnrollment(enrollment), /Yubico/);
  writeFileSync(path("enrollment.json"), JSON.stringify(enrollment));
  writeFileSync(path("run.json"), bytes(goodRun()));
  writeFileSync(path("run.json.seal.json"), JSON.stringify(signRun({ runBytes: bytes(goodRun()), enrollment, hmacKeyHex, tool, trust })));
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL("./gp-seal.mjs", import.meta.url)),
    "verify", path("run.json"), path("enrollment.json")], { encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /INVALID/);
});

test("real harness output passes the sign-time checks", { skip: !process.env.GP_DEMO_BIN }, () => {
  const run = execFileSync(process.env.GP_DEMO_BIN, {
    env: { ...process.env, GP_CRTA_HMAC_KEY_HEX: hmacKeyHex }, stdio: ["ignore", "pipe", "ignore"] });
  checkTags(checkRun(run), hmacKeyHex);
  const seal = signRun({ runBytes: run, enrollment, hmacKeyHex, tool, trust });
  verifyRun({ runBytes: run, seal, enrollment, trust });
});

test("every pinned Yubico PIV attestation CA reaches the pinned root", () => {
  const { root, intermediates } = yubicoTrust();
  const cas = intermediates.filter(c => /CN=Yubico PIV Attestation/.test(c.subject));
  assert.ok(cas.length >= 2);
  for (const ca of cas) {
    const middle = intermediates.find(c => c.subject === ca.issuer && ca.verify(c.publicKey));
    assert.ok(ca.ca && middle?.ca && middle.issuer === root.subject && middle.verify(root.publicKey));
  }
});
