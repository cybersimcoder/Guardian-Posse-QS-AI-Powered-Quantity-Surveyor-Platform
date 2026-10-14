#!/usr/bin/env node
// Mac-owner enrollment/unlock. Do not execute against a cloud or LAN endpoint.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync, createPrivateKey, createPublicKey, randomUUID, sign } from "node:crypto";
import { pathToFileURL } from "node:url";
import protocol from "../../artifacts/api-server/src/lib/macOwnerProtocol.cjs";

const SERVICE = "com.guardianposse.installation-owner.v1";
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function nativeGuard() {
  if (os.platform() !== "darwin" || os.arch() !== "arm64" || !process.getuid?.() ||
      process.env.REPL_ID || process.env.REPLIT_DEPLOYMENT || process.env.REPLIT_DEV_DOMAIN)
    throw Error("Owner unlock is restricted to the signed-in, non-root Apple Silicon Mac user.");
}
function checkedUrl(value, api = false) {
  const u = new URL(value);
  protocol.origin(u.origin);
  if (u.username || u.password || u.search || u.hash || (api && !/^\/api\/?$/.test(u.pathname)))
    throw Error("Use an exact native loopback URL without credentials, query or fragment.");
  return u;
}
function keychain(account, input) {
  const args = input ? ["-i"] : ["find-generic-password", "-s", SERVICE, "-a", account, "-w"];
  const result = spawnSync("/usr/bin/security", args, {
    ...(input ? { input: `add-generic-password -s ${SERVICE} -a ${account} -w ${input}\n` } : {}),
    encoding: "utf8", timeout: 30_000, maxBuffer: 8192,
  });
  // Never print Keychain output/errors: they may contain credential material.
  if (result.error || result.status !== 0) throw Error("Mac Keychain operation refused. Preserve the existing enrollment.");
  return input ? undefined : result.stdout.trim();
}
async function post(api, route, body) {
  const r = await fetch(`${api.href.replace(/\/$/, "")}/platform/mac-owner/${route}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok) throw Error("Native owner API refused access. Check the selected local account, runtime and enrollment; do not disable authentication.");
  return r.json();
}
async function provedHandoff(pin, api, ui) {
  if (!pin.allowedOrigins.includes(ui.origin)) throw Error("Application origin is not enrolled.");
  const { challenge } = await post(api, "challenge", { targetOrigin: ui.origin });
  if (!challenge || challenge.installationId !== pin.installationId || challenge.keyId !== pin.keyId ||
      challenge.targetOrigin !== ui.origin || !UUID.test(challenge.id) ||
      !/^[A-Za-z0-9_-]{43}$/.test(challenge.nonce) || !Number.isSafeInteger(challenge.expiresAt) ||
      challenge.expiresAt <= Date.now() || challenge.expiresAt > Date.now() + 35_000)
    throw Error("Native owner challenge does not match the independent local pin.");
  const account = `uid-${pin.ownerUid}-${pin.installationId}`;
  const secret = keychain(account);
  if (!secret || secret.length > 512 || !/^[A-Za-z0-9+/]+={0,2}$/.test(secret)) throw Error("Invalid private Keychain credential.");
  const privateKey = createPrivateKey({ key: Buffer.from(secret, "base64"), format: "der", type: "pkcs8" });
  if (protocol.keyId(createPublicKey(privateKey).export({ type: "spki", format: "pem" })) !== pin.keyId)
    throw Error("Keychain identity does not match the independently retained public pin.");
  const signature = sign(null, protocol.message(challenge), privateKey).toString("base64url");
  const grant = await post(api, "prove", { id: challenge.id, signature });
  if (typeof grant.code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(grant.code))
    throw Error("Native owner handoff refused.");
  return grant;
}

/** Native main-process use only. Never log this URL or return it through IPC. */
export async function nativeOwnerBrowserURL(apiValue, uiValue) {
  nativeGuard();
  const api = checkedUrl(apiValue, true), ui = checkedUrl(uiValue);
  if (api.hostname !== ui.hostname) throw Error("Use the same loopback hostname for API and browser.");
  const grant = await provedHandoff(protocol.readPin(), api, ui);
  ui.hash = new URLSearchParams({ gp_mac_owner: grant.code }).toString();
  return ui.href;
}

export async function unlock(pin, api, ui, open = true) {
  nativeGuard();
  const grant = await provedHandoff(pin, api, ui);
  if (open) {
    ui.hash = new URLSearchParams({ gp_mac_owner: grant.code }).toString();
    // Keep the one-use capability out of process arguments/process-list output.
    const result = spawnSync("/usr/bin/osascript", [], {
      input: `open location ${JSON.stringify(ui.href)}\n`,
      timeout: 10_000, stdio: ["pipe", "ignore", "ignore"],
    });
    if (result.error || result.status !== 0) throw Error("Unable to open the native owner application.");
  }
  return { status: open ? "OWNER_BROWSER_HANDOFF_ISSUED" : "OWNER_PROOF_VERIFIED",
    accountCustody: "EXISTING_ACCOUNT_UNCHANGED", hardwareAcceptance: "NOT_VERIFIED" };
}
export async function main(args) {
  if (args[0] === "--help") {
    console.log("mac-owner-access.mjs enroll|open --api-url http://localhost:18800/api --ui-url http://localhost:5173/ [--owner-user-id EXISTING_UUID] [--allow-origin EXACT_LOOPBACK_ORIGIN]");
    return;
  }
  nativeGuard();
  const mode = args.shift();
  if (!["enroll", "open"].includes(mode)) throw Error("Choose enroll or open.");
  let apiValue, uiValue, userId;
  const origins = [];
  while (args.length) {
    const option = args.shift(), value = args.shift();
    if (!value) throw Error("Missing option value.");
    if (option === "--api-url") apiValue = value;
    else if (option === "--ui-url") uiValue = value;
    else if (option === "--owner-user-id") userId = value;
    else if (option === "--allow-origin") origins.push(protocol.origin(value));
    else throw Error("Unknown option.");
  }
  if (!apiValue || !uiValue) throw Error("Explicit actual API and application URLs are required.");
  const api = checkedUrl(apiValue, true), ui = checkedUrl(uiValue);
  if (api.hostname !== ui.hostname) throw Error("Use the same loopback hostname for API and browser.");
  let pin;
  if (mode === "enroll") {
    if (!UUID.test(userId || "")) throw Error("An existing, reviewed local administrator UUID is required; email matching is not enrollment.");
    const directory = protocol.stateDirectory();
    if (fs.existsSync(path.join(directory, "owner-pin.json"))) throw Error("An owner pin already exists. Preserve it; enrollment never overwrites identities.");
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const d = fs.lstatSync(directory);
    if (!d.isDirectory() || d.isSymbolicLink() || d.uid !== process.getuid() || (d.mode & 0o077))
      throw Error("Owner state directory is not private or correctly owned.");
    const keys = generateKeyPairSync("ed25519");
    const publicKey = keys.publicKey.export({ type: "spki", format: "pem" }).toString();
    pin = protocol.validatePin({ schema: 1, installationId: randomUUID(), ownerUserId: userId,
      ownerUid: process.getuid(), publicKey, keyId: protocol.keyId(publicKey),
      allowedOrigins: [...new Set([ui.origin, ...origins])] });
    const account = `uid-${pin.ownerUid}-${pin.installationId}`;
    const secret = keys.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
    keychain(account, secret);
    if (keychain(account) !== secret) throw Error("Keychain write could not be independently read back.");
    fs.writeFileSync(path.join(directory, "owner-pin.json"), JSON.stringify(pin) + "\n", { flag: "wx", mode: 0o600 });
  } else {
    if (userId || origins.length) throw Error("Open cannot change account bindings or enrolled origins.");
    pin = protocol.readPin();
  }
  console.log(JSON.stringify(await unlock(pin, api, ui)));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => {
    console.error("Native owner access NOT_READY. Preserve existing accounts/pin/keys; review native toolchain, Keychain consent, API profile and the selected administrator.");
    process.exitCode = 1;
  });
}
