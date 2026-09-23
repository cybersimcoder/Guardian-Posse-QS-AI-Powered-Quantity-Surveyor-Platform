#!/usr/bin/env node
/*
 * Run only on the offline release-authority machine. The input manifest is
 * treated as opaque bytes: signing it does not require, and must not receive,
 * the build host or its private key.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const [manifestArg, privateKeyArg, keyId, outputArg] = process.argv.slice(2);
if (!manifestArg || !privateKeyArg || !keyId || !outputArg) {
  throw new Error("usage: sign-release.mjs MANIFEST-BYTES PRIVATE-KEY-PEM KEY-ID OUTPUT-ENVELOPE");
}
if (!path.isAbsolute(privateKeyArg)) throw new Error("private key path must be absolute on the offline authority machine");
const manifestBytes = fs.readFileSync(manifestArg);
const privateKey = crypto.createPrivateKey(fs.readFileSync(privateKeyArg));
if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("release signing key must be Ed25519");
const signature = crypto.sign(null, manifestBytes, privateKey);
const envelope = {
  schema: "pcm4-release-signature-envelope-v1",
  signatureType: "RELEASE_MANIFEST_SIGNATURE",
  algorithm: "Ed25519",
  keyId,
  signature: signature.toString("base64"),
};
fs.writeFileSync(outputArg, `${JSON.stringify(envelope, null, 2)}\n`, { flag: "wx" });
console.log(`Signed exact manifest bytes; transfer only ${outputArg} to the build host.`);